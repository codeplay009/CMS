require('dotenv').config();
const { MongoClient } = require('mongodb');

async function run() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI not found in .env');
    process.exit(1);
  }
  const client = new MongoClient(uri);
  try {
    await client.connect();
    const db = client.db();
    console.log(`Connected to database: ${db.databaseName}`);

    const result = await db.collection('members').updateMany({}, {
      $set: {
        currentBalancePaise: 0,
        totalDepositsPaise: 0,
        totalWithdrawalsPaise: 0,
        totalInterestPaise: 0,
        updatedAt: new Date().toISOString()
      }
    });

    console.log(`✅ Successfully reset balances to 0 for ${result.modifiedCount} member(s).`);
  } catch (err) {
    console.error('❌ Error updating balances:', err);
  } finally {
    await client.close();
  }
}

run();
