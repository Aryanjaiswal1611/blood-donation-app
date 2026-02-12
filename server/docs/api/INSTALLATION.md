# API Documentation Installation Guide

## Required Dependencies

The API documentation system requires the following npm packages:

```bash
cd server
npm install swagger-ui-express yamljs
npm install --save-dev @types/swagger-ui-express @types/yamljs
```

## Verification

After installation, verify the packages are installed:

```bash
npm list swagger-ui-express yamljs
```

Expected output:
```
blood-donation-server@1.0.0
├── swagger-ui-express@5.0.0
└── yamljs@0.3.0
```

## Starting the Server

Once dependencies are installed, start the development server:

```bash
npm run dev
```

## Accessing Documentation

After the server starts, access the API documentation at:

- **Interactive Swagger UI**: http://localhost:5000/api/docs
- **OpenAPI JSON**: http://localhost:5000/api/docs/openapi.json
- **OpenAPI YAML**: http://localhost:5000/api/docs/openapi.yaml
- **Postman Collection**: http://localhost:5000/api/docs/postman
- **Code Examples**: http://localhost:5000/api/docs/examples
- **Documentation Guide**: http://localhost:5000/api/docs/guide

## Troubleshooting

### Module Not Found Error

If you see an error like:
```
Error: Cannot find module 'swagger-ui-express'
```

Solution:
```bash
cd server
npm install swagger-ui-express yamljs
```

### TypeScript Errors

If you see TypeScript errors:
```bash
npm install --save-dev @types/swagger-ui-express @types/yamljs
```

### Port Already in Use

If port 5000 is already in use:
```bash
# Change PORT in .env file
PORT=5001

# Or set environment variable
PORT=5001 npm run dev
```

## Production Deployment

For production, ensure the OpenAPI spec is accessible:

1. Build the TypeScript code:
```bash
npm run build
```

2. Copy the OpenAPI spec to the dist folder:
```bash
cp -r docs/api dist/docs/
```

3. Start the production server:
```bash
npm start
```

## Docker Deployment

If using Docker, ensure the docs folder is included in the image:

```dockerfile
# In your Dockerfile
COPY server/docs /app/server/docs
```

## Testing the Documentation

Test that all documentation endpoints are working:

```bash
# Test Swagger UI
curl http://localhost:5000/api/docs

# Test OpenAPI JSON
curl http://localhost:5000/api/docs/openapi.json

# Test Postman collection
curl http://localhost:5000/api/docs/postman

# Test code examples
curl http://localhost:5000/api/docs/examples
```

## Next Steps

1. Review the [Developer Guide](./DEVELOPER_GUIDE.md) for integration examples
2. Check the [Quick Reference](./QUICK_REFERENCE.md) for endpoint summaries
3. Use the interactive Swagger UI to test endpoints
4. Download the Postman collection for API testing
