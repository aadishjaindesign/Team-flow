# TeamFlow backend

The current backend uses MongoDB Atlas or a MongoDB replica set. See the [architecture guide](../architecture.md) for data storage and [deployment guide](../deployment.md) for configuration.

The [connection file](../../backend/src/config/db.mjs) reads `MONGO_URL`. Keep credentials in the backend environment.
