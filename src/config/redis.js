const redis = require('redis');
const env = require('./env');

const client = redis.createClient({
    url: env.REDIS_URL
});

client.on('error', (err) => {
    console.error('Redis error:', err);
});

const connectRedis = async () => {
    await client.connect();
    console.log('Redis connected');
}

module.exports = {
    client,
    connectRedis
};