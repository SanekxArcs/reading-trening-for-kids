import { ConvexClient } from "convex/browser";
import { api } from "../../convex/_generated/api";

/** The mailbox, as the sync sees it. */
export interface Transport {
  create(token: string): Promise<unknown>;
  /** Calls back with the latest revision, now and on every change; null means no such family. */
  watch(token: string, onHead: (rev: number | null) => void): () => void;
  pull(
    token: string,
    after: number,
  ): Promise<{ itemId: string; rev: number; sealed: ArrayBuffer }[]>;
  /** False when the family is gone. */
  put(token: string, itemId: string, sealed: ArrayBuffer): Promise<boolean>;
  /** True once nothing is left. */
  erase(token: string): Promise<boolean>;
}

/** One socket for the page. Calls made offline wait for the connection. */
export function convexTransport(url: string): Transport {
  const client = new ConvexClient(url);
  return {
    create: (token) => client.mutation(api.family.create, { token }),
    watch: (token, onHead) => client.onUpdate(api.family.head, { token }, onHead),
    pull: (token, after) => client.query(api.family.pull, { token, after }),
    put: (token, itemId, sealed) => client.mutation(api.family.put, { token, itemId, sealed }),
    erase: (token) => client.mutation(api.family.erase, { token }),
  };
}
