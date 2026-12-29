import fs from 'fs';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { connectDatabase, disconnectDatabase } from '../src/config/db';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_secret_key_for_community_issue_map_123456';

let replSet: MongoMemoryReplSet | null = null;

const LOCAL_MONGOD = 'C:\\Program Files\\MongoDB\\Server\\8.2\\bin\\mongod.exe';

beforeAll(async () => {
  if (process.env.TEST_MONGODB_URI) {
    await connectDatabase(process.env.TEST_MONGODB_URI);
  } else {
    const binaryOpts = fs.existsSync(LOCAL_MONGOD)
      ? { systemBinary: LOCAL_MONGOD }
      : undefined;

    replSet = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: 'wiredTiger' },
      binary: binaryOpts
    });
    const uri = replSet.getUri('community_issue_map_test');
    await connectDatabase(uri);
  }

  // Ensure all Mongoose indexes (unique + 2dsphere) are synced before tests run
  await Promise.all(
    Object.values(mongoose.connection.models).map((model) => model.syncIndexes())
  );
});

afterEach(async () => {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
});

afterAll(async () => {
  await disconnectDatabase();
  if (replSet) {
    await replSet.stop();
    replSet = null;
  }
});
