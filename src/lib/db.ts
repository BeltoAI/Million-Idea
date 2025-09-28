import { MongoClient, Db } from "mongodb";

const uri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/slyos";

// Global in dev to avoid hot-reload creating new clients
declare global {
  // eslint-disable-next-line no-var
  var _mongoClientPromise: Promise<MongoClient> | undefined;
}

let clientPromise: Promise<MongoClient>;
if (!global._mongoClientPromise) {
  const client = new MongoClient(uri, { maxPoolSize: 10 });
  global._mongoClientPromise = client.connect();
}
clientPromise = global._mongoClientPromise;

export async function getDb(): Promise<Db> {
  const client = await clientPromise;
  // db name from URI path or default "slyos"
  const url = new URL(uri.replace("mongodb://", "http://"));
  const dbName = (url.pathname && url.pathname.slice(1)) || "slyos";
  return client.db(dbName);
}
