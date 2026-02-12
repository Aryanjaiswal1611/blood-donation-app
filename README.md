# Blood Donation Communication Platform

A secure healthcare technology system that connects blood donors with blood seekers through intelligent matching and real-time communication.

## 🩸 Overview

The Blood Donation Communication Platform facilitates life-saving blood donations by providing:

- **Real-time Matching**: AI-powered algorithms match donors with seekers based on blood compatibility, location, and availability
- **Secure Communication**: End-to-end encrypted chat system for donor-seeker coordination
- **Emergency Response**: Priority handling for urgent blood requests with immediate notifications
- **Trust & Safety**: Comprehensive verification system and trust scoring for user safety
- **Mobile-First Design**: Responsive interface optimized for emergency situations

## 🏗️ Architecture

This is a monorepo containing:

- **`/client`**: React frontend with TypeScript and Tailwind CSS
- **`/server`**: Node.js/Express backend with MongoDB and Socket.io

## 🚀 Quick Start

### Prerequisites

- Node.js 18+ and npm 9+
- MongoDB 6.0+
- Redis 6.0+ (for caching and sessions)

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd blood-donation-platform
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Set up environment variables**
   ```bash
   # Server environment
   cp server/.env.example server/.env
   # Edit server/.env with your configuration
   ```

4. **Start development servers**
   ```bash
   npm run dev
   ```

   This starts both the frontend (http://localhost:3000) and backend (http://localhost:5000) servers.

### Individual Services

**Backend only:**
```bash
npm run dev:server
```

**Frontend only:**
```bash
npm run dev:client
```

## 🧪 Testing

Run tests for both client and server:
```bash
npm test
```

Run tests with coverage:
```bash
npm run test:coverage
```

## 🔧 Development

### Code Quality

- **Linting**: `npm run lint`
- **Formatting**: `npm run format`
- **Type Checking**: Automatic with TypeScript

### Database Setup

1. **Start MongoDB** (local or Docker)
2. **Database will be created automatically** on first connection
3. **Indexes are created automatically** via Mongoose schemas

### Environment Configuration

Key environment variables (see `server/.env.example`):

- `MONGODB_URI`: MongoDB connection string
- `JWT_ACCESS_SECRET`: JWT signing secret (32+ characters)
- `JWT_REFRESH_SECRET`: Refresh token secret (32+ characters)
- `ENCRYPTION_KEY`: AES-256 encryption key (32 characters)
- `CORS_ORIGIN`: Allowed frontend origins

## 📚 API Documentation

### Health Check
```
GET /health
```

### Authentication (Coming Soon)
```
POST /api/auth/register
POST /api/auth/login
POST /api/auth/refresh
```

### Blood Requests (Coming Soon)
```
GET    /api/requests
POST   /api/requests
GET    /api/requests/:id/matches
```

## 🔒 Security Features

- **Password Security**: bcrypt hashing with configurable rounds
- **JWT Authentication**: Access/refresh token rotation
- **Input Validation**: Comprehensive Joi schemas
- **Rate Limiting**: Configurable per-endpoint limits
- **CORS Protection**: Strict origin validation
- **Security Headers**: Helmet.js configuration
- **Data Encryption**: AES-256 for sensitive data

## 🌍 Deployment

### Production Build
```bash
npm run build
```

### Environment Setup
- Set `NODE_ENV=production`
- Configure production MongoDB and Redis instances
- Set strong JWT secrets and encryption keys
- Configure email service for notifications

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/amazing-feature`
3. Commit changes: `git commit -m 'Add amazing feature'`
4. Push to branch: `git push origin feature/amazing-feature`
5. Open a Pull Request

### Development Guidelines

- Follow TypeScript strict mode
- Write tests for new features
- Use conventional commit messages
- Ensure all linting passes
- Update documentation as needed

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🆘 Support

For support and questions:

- Create an issue in the repository
- Check existing documentation
- Review the troubleshooting guide

## 🎯 Roadmap

- [x] Project setup and infrastructure
- [ ] Authentication system
- [ ] User profile management
- [ ] Blood request system
- [ ] AI-powered matching
- [ ] Real-time chat
- [ ] Notification system
- [ ] Admin dashboard
- [ ] Mobile PWA features

---

**⚠️ Healthcare Notice**: This platform handles sensitive healthcare data. Ensure compliance with local healthcare regulations (HIPAA, GDPR, etc.) before deployment.