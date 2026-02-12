#!/bin/bash
# Initialize MongoDB Replica Set for Production

set -e

echo "Waiting for MongoDB to start..."
sleep 10

echo "Initializing replica set..."
mongosh --host localhost:27017 -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin <<EOF
rs.initiate({
  _id: "rs0",
  members: [
    { _id: 0, host: "mongodb:27017" }
  ]
});
EOF

echo "Replica set initialized successfully!"
