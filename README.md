# 🤖 ClawdBot - Advanced Telegram Bot

A feature-rich Telegram bot with enterprise-grade UI/UX, user management, and interactive features built by Rishabh Dhawad.

## ✨ Key Features

- 🎯 **20+ Commands** - Comprehensive command set with aliases
- 🛡️ **Security** - Rate limiting, error handling, input validation
- 👥 **User Profiles** - Personalized experience with statistics tracking
- 🎛️ **Advanced UI/UX** - Inline keyboards, pagination, breadcrumbs
- ⚡ **Smart Interactions** - Loading messages, auto-suggest, typing indicators
- 🌐 **Multi-language Support** - Language preferences and localization
- 📊 **Real-time Analytics** - Bot status, uptime monitoring, performance metrics
- 🔧 **Developer Tools** - Calculator, weather info, echo commands

## 🚀 Quick Setup

### 1. Create Bot with BotFather
1. Open Telegram and search for `@BotFather`
2. Send `/newbot` command
3. Follow instructions to create your bot
4. Copy the bot token (format: `123456789:ABCdefGHIjklMNOpqrsTUVwxyz`)

### 2. Configure Environment
Create `.env` file with your bot token:
```bash
TELEGRAM_BOT_TOKEN=YOUR_BOT_TOKEN_HERE
```

### 3. Install and Run
```bash
# Install dependencies
npm install

# Start the bot
npm start
```

## 📋 Command Categories

### 🏠 Basic Commands
- `/start, /hello, /hi` - Welcome message with interactive keyboard
- `/help, /commands, /h` - Interactive help with pagination
- `/about, /info` - Detailed bot information
- `/status, /stats` - Real-time bot statistics and performance

### 🎲 Fun Commands
- `/joke` - Random jokes with auto-suggest
- `/quote` - Inspirational quotes with categories
- `/coin` - Coin flip with visual indicators
- `/dice` - Dice roll with emoji display
- `/time` - Current date and time

### 🔧 Utility Commands
- `/echo <message>` - Echo back messages
- `/calc <expression>` - Mathematical calculator
- `/weather <city>` - Weather information (mock data)

### ⚙️ Settings & Profile
- `/settings` - User preferences and configuration
- `/profile` - Personal statistics and activity tracking

## 🎛 Advanced Features

### UI/UX Enhancements
- **Inline Keyboards** - Interactive button callbacks
- **Reply Keyboards** - Persistent menu options
- **Pagination** - Multi-page content navigation
- **Breadcrumb Navigation** - Path tracking (Home > Fun > Joke)
- **Message Editing** - Updates instead of new messages
- **Loading Messages** - Processing indicators
- **Auto-suggest Actions** - Context-aware next steps

### User Management
- **User Profiles** - Command history and statistics
- **Language Preferences** - Multi-language support
- **Notification Settings** - Customizable alerts
- **Activity Tracking** - Usage analytics
- **Command Rankings** - Gamification elements

### Security & Performance
- **Rate Limiting** - 5 requests/minute per user
- **Error Handling** - Graceful fallback messages
- **Typing Indicators** - Enhanced user experience
- **Memory Monitoring** - Resource usage tracking
- **Uptime Monitoring** - Bot performance metrics

## 🏗️ Architecture

### Configuration Structure
```javascript
{
  channels: {
    telegram: {
      enabled: true,
      botToken: process.env.TELEGRAM_BOT_TOKEN,
      dmPolicy: "pairing"
    }
  }
}
```

### Key Components
- **Rate Limiting** - Prevents abuse with sliding window
- **User Profiles** - In-memory user data management
- **Navigation State** - Tracks user journey
- **Message Caching** - Supports message editing
- **Callback Handling** - Advanced button interactions

## 🛠️ Development

### Running in Development
```bash
npm start
```

### Environment Variables
- `TELEGRAM_BOT_TOKEN` - Your bot token (required)

### Project Structure
```
ClawdBot/
├── main.js          # Main bot logic
├── package.json      # Dependencies and scripts
├── .env             # Environment variables
├── .gitignore       # Git exclusions
└── README.md        # This file
```

## 📊 Bot Statistics

The bot tracks:
- Total users and commands
- Memory usage and performance
- System information
- User activity levels
- Command usage patterns

## 🔒 DM Access & Pairing

DM access uses "pairing" policy by default:
- Auto-approves new users in private chats
- Can be modified for manual approval
- Tracks user pairing status

## 🌟 Built With

- **Node.js** - Runtime environment
- **node-telegram-bot-api** - Telegram Bot API wrapper
- **dotenv** - Environment variable management

## 👤 Author

**Created by Rishabh Dhawad**
- 📅 January 2026
- 🚀 Advanced Telegram Bot Development
- 💼 Enterprise-grade features

## 📄 License

ISC License - Free to use and modify

---

🤖 **Experience the future of Telegram bots with ClawdBot!**
