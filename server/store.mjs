import { initializeApp, deleteApp } from "firebase/app";
import {
  initializeAuth,
  inMemoryPersistence,
  signInWithEmailAndPassword,
} from "firebase/auth";
import {
  doc,
  getDoc,
  getFirestore,
  runTransaction,
} from "firebase/firestore/lite";
import config from "../firebase/config.json" with { type: "json" };
import { randomUUID } from "node:crypto";

export function credentials() {
  return JSON.parse(
    Buffer.from(process.env.TRACKER_WORKER, "base64").toString(),
  );
}
const parse = (snapshot, fallback) =>
  snapshot.data()?.json ? JSON.parse(snapshot.data().json) : fallback;
const pack = (data) => {
  const json = JSON.stringify(data);
  if (Buffer.byteLength(json) > 1000000) throw Error("Firestore document full");
  return { json };
};
export async function connect(account, fn) {
  const app = initializeApp(config, randomUUID());
  try {
    const auth = initializeAuth(app, { persistence: inMemoryPersistence });
    const { user } = await signInWithEmailAndPassword(
      auth,
      account.email,
      account.password,
    );
    if (user.uid !== account.uid) throw Error("Worker UID mismatch");
    const db = getFirestore(app);
    const artists = doc(db, "private/artists"),
      queue = doc(db, "private/codex"),
      daily = doc(db, "private/daily"),
      decisions = doc(db, "private/codexDecisions");
    async function readState(get) {
      const [a, q, d, h] = await Promise.all(
        [artists, queue, decisions, daily].map((ref) => get(ref)),
      );
      const state = {
        artists: parse(a, null),
        queue: parse(q, { pending: [], runs: [] }),
        decisions: parse(d, {}),
        history: parse(h, []),
      };
      if (!state.artists) throw Error("Missing artist list");
      return state;
    }
    return await fn({
      status: () => readState(getDoc),
      artists: async () => parse(await getDoc(artists), []),
      daily: async () => parse(await getDoc(daily), []),
      // Keep bot delivery state separate from scan history in the worker's
      // existing private document. Never send messages inside a transaction.
      telegram: (apply) =>
        runTransaction(db, async (tx) => {
          const [a, d] = await Promise.all([tx.get(artists), tx.get(daily)]);
          const list = parse(a, null);
          if (!Array.isArray(list)) throw Error("Missing artist list");
          const before = d.data()?.telegram;
          const { state, result } = apply(list, before ? JSON.parse(before) : null);
          const after = JSON.stringify(state);
          if (before !== after) tx.set(daily, { telegram: after }, { merge: true });
          return result;
        }),
      commit: (apply) =>
        runTransaction(db, async (tx) => {
          const state = await readState((ref) => tx.get(ref));
          const result = apply(state);
          if (!result) return;
          tx.set(artists, pack(state.artists));
          tx.set(queue, pack(state.queue));
          tx.set(daily, pack(state.history.slice(0, 60)), { merge: true });
          tx.set(
            doc(db, "public/dashboard"),
            pack(state.artists.map(({ name, gigs }) => ({ name, gigs }))),
          );
          return result;
        }),
    });
  } finally {
    await deleteApp(app);
  }
}
