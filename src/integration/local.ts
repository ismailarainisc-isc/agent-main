import type { Provider, Request, Chunk } from './index.ts';
// Explicit local callback; no network transport or implicit model credentials.
export function localProvider(id:string,models:readonly string[],handler:(req:Readonly<Request>,signal:AbortSignal)=>AsyncIterable<Chunk>):Provider{return {id,models:[...models],stream:handler};}
