import { Router } from 'express';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yamljs';
import path from 'path';
import { readFileSync } from 'fs';

const router = Router();

// Load OpenAPI specification
const openApiPath = path.join(__dirname, '../../docs/api/openapi.yaml');
let swaggerDocument: any;

try {
  swaggerDocument = YAML.load(openApiPath);
} catch (error) {
  console.error('Failed to load OpenAPI specification:', error);
  // Fallback to basic documentation
  swaggerDocument = {
    openapi: '3.0.3',
    info: {
      title: 'Blood Donation Platform API',
      version: '1.0.0',
      description: 'API documentation is being loaded...'
    },
    paths: {}
  };
}

// Swagger UI options
const swaggerUiOptions = {
  customCss: `
    .swagger-ui .topbar { display: none }
    .swagger-ui .info { margin: 50px 0 }
    .swagger-ui .scheme-container { background: #1a1a1a; padding: 20px; border-radius: 4px }
  `,
  customSiteTitle: 'Blood Donation Platform API Docs',
  customfavIcon: '/favicon.ico',
  swaggerOptions: {
    persistAuthorization: true,
    displayRequestDuration: true,
    filter: true,
    tryItOutEnabled: true,
    requestSnippetsEnabled: true,
    syntaxHighlight: {
      activate: true,
      theme: 'monokai'
    }
  }
};

// Serve Swagger UI
router.use('/', swaggerUi.serve);
router.get('/', swaggerUi.setup(swaggerDocument, swaggerUiOptions));

// Serve raw OpenAPI spec as JSON
router.get('/openapi.json', (_req, res) => {
  res.json(swaggerDocument);
});

// Serve raw OpenAPI spec as YAML
router.get('/openapi.yaml', (_req, res) => {
  try {
    const yamlContent = readFileSync(openApiPath, 'utf8');
    res.type('text/yaml').send(yamlContent);
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to load OpenAPI specification'
    });
  }
});

// API documentation landing page
router.get('/guide', (_req, res) => {
  res.json({
    success: true,
    message: 'Blood Donation Platform API Documentation',
    resources: {
      interactiveDocs: '/api/docs',
      openApiJson: '/api/docs/openapi.json',
      openApiYaml: '/api/docs/openapi.yaml',
      developerGuide: 'See server/docs/api/DEVELOPER_GUIDE.md',
      postmanCollection: '/api/docs/postman',
      codeExamples: '/api/docs/examples'
    },
    quickStart: {
      step1: 'Register a new user: POST /api/auth/register',
      step2: 'Login to get access token: POST /api/auth/login',
      step3: 'Use the access token in Authorization header: Bearer <token>',
      step4: 'Explore endpoints in interactive docs: /api/docs'
    }
  });
});

// Generate Postman collection
router.get('/postman', (_req, res) => {
  const postmanCollection = {
    info: {
      name: 'Blood Donation Platform API',
      description: 'Complete API collection for Blood Donation Platform',
      schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json'
    },
    auth: {
      type: 'bearer',
      bearer: [
        {
          key: 'token',
          value: '{{accessToken}}',
          type: 'string'
        }
      ]
    },
    variable: [
      {
        key: 'baseUrl',
        value: 'http://localhost:5000/api',
        type: 'string'
      },
      {
        key: 'accessToken',
        value: '',
        type: 'string'
      }
    ],
    item: [
      {
        name: 'Authentication',
        item: [
          {
            name: 'Register',
            request: {
              method: 'POST',
              header: [
                {
                  key: 'Content-Type',
                  value: 'application/json'
                }
              ],
              body: {
                mode: 'raw',
                raw: JSON.stringify({
                  email: 'john.doe@example.com',
                  password: 'SecurePass123!',
                  firstName: 'John',
                  lastName: 'Doe',
                  role: 'donor',
                  bloodGroup: 'O+',
                  location: {
                    city: 'San Francisco',
                    state: 'California',
                    country: 'USA',
                    coordinates: [-122.4194, 37.7749]
                  }
                }, null, 2)
              },
              url: {
                raw: '{{baseUrl}}/auth/register',
                host: ['{{baseUrl}}'],
                path: ['auth', 'register']
              }
            }
          },
          {
            name: 'Login',
            event: [
              {
                listen: 'test',
                script: {
                  exec: [
                    'if (pm.response.code === 200) {',
                    '    const response = pm.response.json();',
                    '    pm.collectionVariables.set("accessToken", response.data.accessToken);',
                    '}'
                  ]
                }
              }
            ],
            request: {
              method: 'POST',
              header: [
                {
                  key: 'Content-Type',
                  value: 'application/json'
                }
              ],
              body: {
                mode: 'raw',
                raw: JSON.stringify({
                  email: 'john.doe@example.com',
                  password: 'SecurePass123!'
                }, null, 2)
              },
              url: {
                raw: '{{baseUrl}}/auth/login',
                host: ['{{baseUrl}}'],
                path: ['auth', 'login']
              }
            }
          },
          {
            name: 'Get Profile',
            request: {
              method: 'GET',
              header: [],
              url: {
                raw: '{{baseUrl}}/auth/profile',
                host: ['{{baseUrl}}'],
                path: ['auth', 'profile']
              }
            }
          },
          {
            name: 'Refresh Token',
            request: {
              method: 'POST',
              header: [],
              url: {
                raw: '{{baseUrl}}/auth/refresh',
                host: ['{{baseUrl}}'],
                path: ['auth', 'refresh']
              }
            }
          },
          {
            name: 'Logout',
            request: {
              method: 'POST',
              header: [],
              url: {
                raw: '{{baseUrl}}/auth/logout',
                host: ['{{baseUrl}}'],
                path: ['auth', 'logout']
              }
            }
          }
        ]
      },
      {
        name: 'Donor Profile',
        item: [
          {
            name: 'Create Donor Profile',
            request: {
              method: 'POST',
              header: [
                {
                  key: 'Content-Type',
                  value: 'application/json'
                }
              ],
              body: {
                mode: 'raw',
                raw: JSON.stringify({
                  bloodGroup: 'O+',
                  maxDistance: 25,
                  emergencyOnly: false,
                  preferredTimes: ['morning', 'evening']
                }, null, 2)
              },
              url: {
                raw: '{{baseUrl}}/donors/profile',
                host: ['{{baseUrl}}'],
                path: ['donors', 'profile']
              }
            }
          },
          {
            name: 'Get Donor Profile',
            request: {
              method: 'GET',
              header: [],
              url: {
                raw: '{{baseUrl}}/donors/profile',
                host: ['{{baseUrl}}'],
                path: ['donors', 'profile']
              }
            }
          },
          {
            name: 'Update Availability',
            request: {
              method: 'PUT',
              header: [
                {
                  key: 'Content-Type',
                  value: 'application/json'
                }
              ],
              body: {
                mode: 'raw',
                raw: JSON.stringify({
                  isAvailable: true
                }, null, 2)
              },
              url: {
                raw: '{{baseUrl}}/donors/availability',
                host: ['{{baseUrl}}'],
                path: ['donors', 'availability']
              }
            }
          },
          {
            name: 'Record Donation',
            request: {
              method: 'POST',
              header: [
                {
                  key: 'Content-Type',
                  value: 'application/json'
                }
              ],
              body: {
                mode: 'raw',
                raw: JSON.stringify({
                  date: new Date().toISOString(),
                  location: 'City Blood Bank',
                  bloodType: 'O+',
                  unitsCollected: 1,
                  notes: 'Routine donation'
                }, null, 2)
              },
              url: {
                raw: '{{baseUrl}}/donors/donation',
                host: ['{{baseUrl}}'],
                path: ['donors', 'donation']
              }
            }
          },
          {
            name: 'Get Donation History',
            request: {
              method: 'GET',
              header: [],
              url: {
                raw: '{{baseUrl}}/donors/history',
                host: ['{{baseUrl}}'],
                path: ['donors', 'history']
              }
            }
          }
        ]
      },
      {
        name: 'Blood Requests',
        item: [
          {
            name: 'Create Blood Request',
            request: {
              method: 'POST',
              header: [
                {
                  key: 'Content-Type',
                  value: 'application/json'
                }
              ],
              body: {
                mode: 'raw',
                raw: JSON.stringify({
                  bloodGroup: 'O+',
                  urgencyLevel: 'high',
                  unitsNeeded: 2,
                  location: {
                    hospital: 'City General Hospital',
                    address: '123 Main St',
                    city: 'San Francisco',
                    coordinates: [-122.4194, 37.7749]
                  },
                  patientInfo: {
                    age: 45,
                    gender: 'male',
                    condition: 'Surgery preparation'
                  },
                  description: 'Urgent need for O+ blood for scheduled surgery'
                }, null, 2)
              },
              url: {
                raw: '{{baseUrl}}/requests',
                host: ['{{baseUrl}}'],
                path: ['requests']
              }
            }
          },
          {
            name: 'Get Blood Requests',
            request: {
              method: 'GET',
              header: [],
              url: {
                raw: '{{baseUrl}}/requests?limit=20&offset=0',
                host: ['{{baseUrl}}'],
                path: ['requests'],
                query: [
                  {
                    key: 'limit',
                    value: '20'
                  },
                  {
                    key: 'offset',
                    value: '0'
                  }
                ]
              }
            }
          },
          {
            name: 'Find Matching Donors',
            request: {
              method: 'GET',
              header: [],
              url: {
                raw: '{{baseUrl}}/requests/:requestId/matches?maxDistance=50',
                host: ['{{baseUrl}}'],
                path: ['requests', ':requestId', 'matches'],
                query: [
                  {
                    key: 'maxDistance',
                    value: '50'
                  }
                ],
                variable: [
                  {
                    key: 'requestId',
                    value: ''
                  }
                ]
              }
            }
          },
          {
            name: 'Contact Donor',
            request: {
              method: 'POST',
              header: [
                {
                  key: 'Content-Type',
                  value: 'application/json'
                }
              ],
              body: {
                mode: 'raw',
                raw: JSON.stringify({
                  donorId: ''
                }, null, 2)
              },
              url: {
                raw: '{{baseUrl}}/requests/:requestId/contact-donor',
                host: ['{{baseUrl}}'],
                path: ['requests', ':requestId', 'contact-donor'],
                variable: [
                  {
                    key: 'requestId',
                    value: ''
                  }
                ]
              }
            }
          }
        ]
      },
      {
        name: 'Chat',
        item: [
          {
            name: 'Create Chat Room',
            request: {
              method: 'POST',
              header: [
                {
                  key: 'Content-Type',
                  value: 'application/json'
                }
              ],
              body: {
                mode: 'raw',
                raw: JSON.stringify({
                  requestId: '',
                  donorId: ''
                }, null, 2)
              },
              url: {
                raw: '{{baseUrl}}/chat/rooms',
                host: ['{{baseUrl}}'],
                path: ['chat', 'rooms']
              }
            }
          },
          {
            name: 'Get Chat Rooms',
            request: {
              method: 'GET',
              header: [],
              url: {
                raw: '{{baseUrl}}/chat/rooms?status=active',
                host: ['{{baseUrl}}'],
                path: ['chat', 'rooms'],
                query: [
                  {
                    key: 'status',
                    value: 'active'
                  }
                ]
              }
            }
          },
          {
            name: 'Get Message History',
            request: {
              method: 'GET',
              header: [],
              url: {
                raw: '{{baseUrl}}/chat/rooms/:roomId/messages?limit=50&offset=0',
                host: ['{{baseUrl}}'],
                path: ['chat', 'rooms', ':roomId', 'messages'],
                query: [
                  {
                    key: 'limit',
                    value: '50'
                  },
                  {
                    key: 'offset',
                    value: '0'
                  }
                ],
                variable: [
                  {
                    key: 'roomId',
                    value: ''
                  }
                ]
              }
            }
          },
          {
            name: 'Send Message',
            request: {
              method: 'POST',
              header: [
                {
                  key: 'Content-Type',
                  value: 'application/json'
                }
              ],
              body: {
                mode: 'raw',
                raw: JSON.stringify({
                  content: 'Hello! I need blood donation.',
                  messageType: 'text'
                }, null, 2)
              },
              url: {
                raw: '{{baseUrl}}/chat/rooms/:roomId/messages',
                host: ['{{baseUrl}}'],
                path: ['chat', 'rooms', ':roomId', 'messages'],
                variable: [
                  {
                    key: 'roomId',
                    value: ''
                  }
                ]
              }
            }
          }
        ]
      }
    ]
  };

  res.json(postmanCollection);
});

// Code examples endpoint
router.get('/examples', (_req, res) => {
  res.json({
    success: true,
    message: 'API Code Examples',
    examples: {
      javascript: {
        registration: `
const axios = require('axios');

async function register() {
  const response = await axios.post('http://localhost:5000/api/auth/register', {
    email: 'john.doe@example.com',
    password: 'SecurePass123!',
    firstName: 'John',
    lastName: 'Doe',
    role: 'donor',
    bloodGroup: 'O+',
    location: {
      city: 'San Francisco',
      state: 'California',
      country: 'USA',
      coordinates: [-122.4194, 37.7749]
    }
  });
  
  return response.data;
}
        `,
        authentication: `
const accessToken = localStorage.getItem('accessToken');

const response = await axios.get('http://localhost:5000/api/auth/profile', {
  headers: {
    'Authorization': \`Bearer \${accessToken}\`
  }
});
        `,
        websocket: `
const io = require('socket.io-client');

const socket = io('http://localhost:5000', {
  auth: { token: accessToken },
  transports: ['websocket']
});

socket.on('connect', () => {
  console.log('Connected to WebSocket');
});

socket.emit('join_room', { roomId }, (response) => {
  console.log('Joined room:', response);
});
        `
      },
      python: {
        registration: `
import requests

def register():
    url = 'http://localhost:5000/api/auth/register'
    data = {
        'email': 'john.doe@example.com',
        'password': 'SecurePass123!',
        'firstName': 'John',
        'lastName': 'Doe',
        'role': 'donor',
        'bloodGroup': 'O+',
        'location': {
            'city': 'San Francisco',
            'state': 'California',
            'country': 'USA',
            'coordinates': [-122.4194, 37.7749]
        }
    }
    
    response = requests.post(url, json=data)
    return response.json()
        `,
        authentication: `
headers = {
    'Authorization': f'Bearer {access_token}'
}

response = requests.get('http://localhost:5000/api/auth/profile', headers=headers)
        `
      },
      curl: {
        registration: `
curl -X POST http://localhost:5000/api/auth/register \\
  -H "Content-Type: application/json" \\
  -d '{
    "email": "john.doe@example.com",
    "password": "SecurePass123!",
    "firstName": "John",
    "lastName": "Doe",
    "role": "donor",
    "bloodGroup": "O+",
    "location": {
      "city": "San Francisco",
      "state": "California",
      "country": "USA",
      "coordinates": [-122.4194, 37.7749]
    }
  }'
        `,
        authentication: `
curl -X GET http://localhost:5000/api/auth/profile \\
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
        `
      }
    },
    documentation: 'See server/docs/api/DEVELOPER_GUIDE.md for complete examples'
  });
});

export default router;
