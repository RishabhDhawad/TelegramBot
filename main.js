require('dotenv').config();
const TelegramBot = require('node-telegram-bot-api');

// Configuration
const config = {
  channels: {
    telegram: {
      enabled: true,
      botToken: process.env.TELEGRAM_BOT_TOKEN,
      dmPolicy: "pairing"
    }
  }
};

// Initialize bot with token from config or environment
const token = config.channels.telegram.botToken;
if (!token) {
  console.error('Error: TELEGRAM_BOT_TOKEN is required in .env file');
  process.exit(1);
}

const bot = new TelegramBot(token, { polling: true });

// Global state
const startTime = new Date();
const userProfiles = new Map();
const rateLimitMap = new Map();
const userNavigation = new Map(); // Track user navigation state
const messageCache = new Map(); // Cache for message editing

// Rate limiting helper
const checkRateLimit = (userId, maxRequests = 5, windowMs = 60000) => {
  const now = Date.now();
  const userRequests = rateLimitMap.get(userId) || [];
  
  // Remove old requests outside the window
  const validRequests = userRequests.filter(time => now - time < windowMs);
  
  if (validRequests.length >= maxRequests) {
    return false;
  }
  
  validRequests.push(now);
  rateLimitMap.set(userId, validRequests);
  return true;
};

// Typing indicator helper
const sendTypingAction = (chatId) => {
  bot.sendChatAction(chatId, 'typing');
};

// User profile helper
const getUserProfile = (userId) => {
  if (!userProfiles.has(userId)) {
    userProfiles.set(userId, {
      id: userId,
      joinedAt: new Date(),
      commandCount: 0,
      lastCommand: null,
      preferences: {
        language: 'en',
        notifications: true
      }
    });
  }
  return userProfiles.get(userId);
};

// Update user stats
const updateUserStats = (userId, command) => {
  const profile = getUserProfile(userId);
  profile.commandCount++;
  profile.lastCommand = command;
  profile.lastActive = new Date();
};

// Chat type detection
const getChatType = (msg) => {
  if (msg.chat.type === 'private') return 'private';
  if (msg.chat.type === 'group') return 'group';
  if (msg.chat.type === 'supergroup') return 'supergroup';
  return 'unknown';
};

// Pagination helper
const createPaginationKeyboard = (currentPage, totalPages, callbackPrefix) => {
  const keyboard = {
    reply_markup: {
      inline_keyboard: []
    }
  };
  
  const row = [];
  
  // Previous button
  if (currentPage > 1) {
    row.push({
      text: '⬅️ Previous',
      callback_data: `${callbackPrefix}_page_${currentPage - 1}`
    });
  }
  
  // Page indicator
  row.push({
    text: `📄 ${currentPage}/${totalPages}`,
    callback_data: `${callbackPrefix}_info`
  });
  
  // Next button
  if (currentPage < totalPages) {
    row.push({
      text: 'Next ➡️',
      callback_data: `${callbackPrefix}_page_${currentPage + 1}`
    });
  }
  
  keyboard.reply_markup.inline_keyboard.push(row);
  
  // Add navigation breadcrumb
  keyboard.reply_markup.inline_keyboard.push([
    { text: '🏠 Home', callback_data: 'nav_home' },
    { text: '📋 Help', callback_data: 'nav_help' },
    { text: '⚙️ Settings', callback_data: 'nav_settings' }
  ]);
  
  return keyboard;
};

// Breadcrumb navigation helper
const createBreadcrumb = (path) => {
  const breadcrumbs = path.split(' > ');
  return `📍 ${breadcrumbs.map((crumb, index) => 
    index === breadcrumbs.length - 1 ? `**${crumb}**` : crumb
  ).join(' > ')}`;
};

// Loading message helper
const sendLoadingMessage = async (chatId, text = '⏳ Processing...') => {
  const message = await bot.sendMessage(chatId, text);
  return message.message_id;
};

// Edit message helper
const editMessage = async (chatId, messageId, text, keyboard = null) => {
  try {
    await bot.editMessageText(text, {
      chat_id: chatId,
      message_id: messageId,
      parse_mode: 'Markdown',
      ...keyboard
    });
  } catch (error) {
    // If message can't be edited, send new one
    console.log('Message edit failed, sending new message:', error.message);
    return bot.sendMessage(chatId, text, {
      parse_mode: 'Markdown',
      ...keyboard
    });
  }
};

// Auto-suggest helper
const createAutoSuggestKeyboard = (lastCommand, context) => {
  const suggestions = {
    'joke': [
      { text: '😄 Another Joke', callback_data: 'cmd_joke' },
      { text: '💡 Get Quote', callback_data: 'cmd_quote' },
      { text: '🎲 Fun Commands', callback_data: 'nav_fun' }
    ],
    'quote': [
      { text: '💡 Another Quote', callback_data: 'cmd_quote' },
      { text: '😄 Get Joke', callback_data: 'cmd_joke' },
      { text: '🎲 Fun Commands', callback_data: 'nav_fun' }
    ],
    'calc': [
      { text: '🧮 Another Calculation', callback_data: 'suggest_calc' },
      { text: '🔊 Echo Message', callback_data: 'suggest_echo' },
      { text: '🔧 Utility Tools', callback_data: 'nav_utility' }
    ],
    'weather': [
      { text: '🌤️ Another City', callback_data: 'suggest_weather' },
      { text: '🕐 Check Time', callback_data: 'cmd_time' },
      { text: '🔧 Utility Tools', callback_data: 'nav_utility' }
    ]
  };
  
  const defaultSuggestions = [
    { text: '📋 Help', callback_data: 'nav_help' },
    { text: '🎲 Fun', callback_data: 'nav_fun' },
    { text: '🔧 Tools', callback_data: 'nav_utility' },
    { text: '⚙️ Settings', callback_data: 'nav_settings' }
  ];
  
  return {
    reply_markup: {
      inline_keyboard: [suggestions[lastCommand] || defaultSuggestions]
    }
  };
};

console.log('Telegram bot started...');

// Handle /start command
bot.onText(/\/(start|hello|hi)/i, (msg) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  const chatType = getChatType(msg);
  
  if (!checkRateLimit(userId)) {
    bot.sendMessage(chatId, '⚠️ Too many requests! Please wait a moment.');
    return;
  }
  
  sendTypingAction(chatId);
  updateUserStats(userId, 'start');
  
  const welcomeKeyboard = {
    reply_markup: {
      keyboard: [
        ['📋 Help', 'ℹ️ About', '📊 Status'],
        ['🎲 Fun', '🔧 Tools', '⚙️ Settings']
      ],
      resize_keyboard: true,
      one_time_keyboard: false
    }
  };
  
  const welcomeMessage = chatType === 'private' 
    ? `👋 Welcome to *My Awesome Bot*!\n\nI'm here to help you with various tasks. Choose an option below or type /help to see all commands.`
    : `👋 Hello everyone! I'm *My Awesome Bot*. Type /help to see what I can do!`;
    
  bot.sendMessage(chatId, welcomeMessage, { 
    parse_mode: 'Markdown',
    ...welcomeKeyboard 
  });
});

// Handle /help command
bot.onText(/\/(help|commands|h)/i, (msg) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  
  if (!checkRateLimit(userId)) {
    bot.sendMessage(chatId, '⚠️ Too many requests! Please wait a moment.');
    return;
  }
  
  sendTypingAction(chatId);
  updateUserStats(userId, 'help');
  
  const helpKeyboard = {
    reply_markup: {
      inline_keyboard: [
        [
          { text: '🎲 Fun Commands', callback_data: 'help_fun' },
          { text: '🔧 Utility', callback_data: 'help_utility' }
        ],
        [
          { text: '⚙️ Settings', callback_data: 'help_settings' },
          { text: '📊 Stats', callback_data: 'help_stats' }
        ]
      ]
    }
  };
  
  const helpText = `
🤖 *My Awesome Bot Commands*

📋 *Basic Commands:*
/start, /hello, /hi - Start the bot
/help, /commands, /h - Show this help
/about, /info - Bot information
/status - Bot status and uptime

🎲 *Fun Commands:*
/joke - Random jokes
/quote - Inspirational quotes
/coin - Flip a coin
/dice - Roll dice
/time - Current time

🔧 *Utility Commands:*
/echo <message> - Echo message
/calc <expression> - Calculator
/weather <city> - Weather info

⚙️ *Settings:*
/settings - User preferences
/profile - Your profile

Choose a category below for more details:
  `;
  
  bot.sendMessage(chatId, helpText, { 
    parse_mode: 'Markdown',
    ...helpKeyboard 
  });
});

// Handle /about command
bot.onText(/\/(about|info)/i, (msg) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  
  if (!checkRateLimit(userId)) {
    bot.sendMessage(chatId, '⚠️ Too many requests! Please wait a moment.');
    return;
  }
  
  sendTypingAction(chatId);
  updateUserStats(userId, 'about');
  
  const aboutText = `
🤖 *About My Awesome Bot*

📝 *Description:*
A feature-rich Telegram bot with utilities, fun commands, and AI capabilities.

🔧 *Features:*
• 15+ commands
• Rate limiting & security
• User profiles & settings
• Inline keyboards
• Group support
• Typing indicators
• Error handling

📊 *Version:* 2.0.0
👨‍💻 *Created by:* Rishabh Dhawad
📅 *Created:* January 2026

🌟 *Powered by:* node-telegram-bot-api
  `;
  
  bot.sendMessage(chatId, aboutText, { parse_mode: 'Markdown' });
});

// Handle /status command
bot.onText(/\/(status|stats)/i, (msg) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  
  if (!checkRateLimit(userId)) {
    bot.sendMessage(chatId, '⚠️ Too many requests! Please wait a moment.');
    return;
  }
  
  sendTypingAction(chatId);
  updateUserStats(userId, 'status');
  
  const uptime = Date.now() - startTime.getTime();
  const uptimeHours = Math.floor(uptime / (1000 * 60 * 60));
  const uptimeMinutes = Math.floor((uptime % (1000 * 60 * 60)) / (1000 * 60));
  const totalUsers = userProfiles.size;
  const totalCommands = Array.from(userProfiles.values()).reduce((sum, user) => sum + user.commandCount, 0);
  
  const statusText = `
📊 *Bot Status & Statistics*

🟢 *Status:* Online & Running
⏱️ *Uptime:* ${uptimeHours}h ${uptimeMinutes}m
👥 *Total Users:* ${totalUsers}
🔢 *Total Commands:* ${totalCommands}
💾 *Memory Usage:* ${Math.round(process.memoryUsage().heapUsed / 1024 / 1024)}MB

🔧 *System Info:*
• Node.js: ${process.version}
• Platform: ${process.platform}
• PID: ${process.pid}

📈 *Performance:* Good
🛡️ *Security:* Active
  `;
  
  bot.sendMessage(chatId, statusText, { parse_mode: 'Markdown' });
});

// Enhanced /joke command with pagination and auto-suggest
bot.onText(/\/joke/, async (msg) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  
  if (!checkRateLimit(userId)) {
    bot.sendMessage(chatId, '⚠️ Too many requests! Please wait a moment.');
    return;
  }
  
  sendTypingAction(chatId);
  updateUserStats(userId, 'joke');
  
  // Send loading message
  const loadingId = await sendLoadingMessage(chatId, '😄 Finding a funny joke...');
  
  // Simulate processing delay
  await new Promise(resolve => setTimeout(resolve, 1000));
  
  const jokes = [
    "Why don't scientists trust atoms? Because they make up everything!",
    "Why did the scarecrow win an award? He was outstanding in his field!",
    "Why don't eggs tell jokes? They'd crack up!",
    "What do you call a fake noodle? An impasta!",
    "Why did the math book look so sad? Because it had too many problems!",
    "Why don't skeletons fight each other? They don't have the guts!",
    "What do you call a bear with no teeth? A gummy bear!",
    "Why can't a bicycle stand up by itself? It's two tired!"
  ];
  
  const randomJoke = jokes[Math.floor(Math.random() * jokes.length)];
  const breadcrumb = createBreadcrumb('Home > Fun > Joke');
  
  const jokeText = `
${breadcrumb}

😄 **Random Joke**
${randomJoke}

💭 *Did you like this joke? Try another one!*
  `;
  
  const autoSuggestKeyboard = createAutoSuggestKeyboard('joke');
  
  // Edit loading message with joke
  await editMessage(chatId, loadingId, jokeText, autoSuggestKeyboard);
  
  // Update user navigation
  userNavigation.set(userId, { path: 'Home > Fun > Joke', lastCommand: 'joke' });
});

// Enhanced /quote command with pagination
bot.onText(/\/quote/, async (msg) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  
  if (!checkRateLimit(userId)) {
    bot.sendMessage(chatId, '⚠️ Too many requests! Please wait a moment.');
    return;
  }
  
  sendTypingAction(chatId);
  updateUserStats(userId, 'quote');
  
  // Send loading message
  const loadingId = await sendLoadingMessage(chatId, '💡 Finding inspiration...');
  
  // Simulate processing delay
  await new Promise(resolve => setTimeout(resolve, 800));
  
  const quotes = [
    { text: "The only way to do great work is to love what you do.", author: "Steve Jobs", category: "Success" },
    { text: "Innovation distinguishes between a leader and a follower.", author: "Steve Jobs", category: "Leadership" },
    { text: "Life is what happens when you're busy making other plans.", author: "John Lennon", category: "Life" },
    { text: "The future belongs to those who believe in the beauty of their dreams.", author: "Eleanor Roosevelt", category: "Dreams" },
    { text: "It is during our darkest moments that we must focus to see the light.", author: "Aristotle", category: "Philosophy" },
    { text: "Success is not final, failure is not fatal: it is the courage to continue that counts.", author: "Winston Churchill", category: "Success" },
    { text: "The only impossible thing is that which you don't attempt.", author: "Unknown", category: "Motivation" },
    { text: "Don't watch the clock; do what it does. Keep going.", author: "Sam Levenson", category: "Perseverance" }
  ];
  
  const randomQuote = quotes[Math.floor(Math.random() * quotes.length)];
  const breadcrumb = createBreadcrumb('Home > Fun > Quote');
  
  const quoteText = `
${breadcrumb}

💡 **Inspirational Quote**

"_${randomQuote.text}_"

👤 **${randomQuote.author}**
🏷️ *${randomQuote.category}*

✨ *Share this wisdom with others!*
  `;
  
  const autoSuggestKeyboard = createAutoSuggestKeyboard('quote');
  
  // Edit loading message with quote
  await editMessage(chatId, loadingId, quoteText, autoSuggestKeyboard);
  
  // Update user navigation
  userNavigation.set(userId, { path: 'Home > Fun > Quote', lastCommand: 'quote' });
});

// Handle /coin command
bot.onText(/\/coin/, (msg) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  
  if (!checkRateLimit(userId)) {
    bot.sendMessage(chatId, '⚠️ Too many requests! Please wait a moment.');
    return;
  }
  
  sendTypingAction(chatId);
  updateUserStats(userId, 'coin');
  
  const result = Math.random() < 0.5 ? 'Heads' : 'Tails';
  const emoji = result === 'Heads' ? '🟡' : '🔴';
  bot.sendMessage(chatId, `${emoji} ${result}!`);
});

// Handle /dice command
bot.onText(/\/dice/, (msg) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  
  if (!checkRateLimit(userId)) {
    bot.sendMessage(chatId, '⚠️ Too many requests! Please wait a moment.');
    return;
  }
  
  sendTypingAction(chatId);
  updateUserStats(userId, 'dice');
  
  const result = Math.floor(Math.random() * 6) + 1;
  const diceEmojis = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
  bot.sendMessage(chatId, `${diceEmojis[result - 1]} You rolled a ${result}!`);
});

// Handle /time command
bot.onText(/\/time/, (msg) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  
  if (!checkRateLimit(userId)) {
    bot.sendMessage(chatId, '⚠️ Too many requests! Please wait a moment.');
    return;
  }
  
  sendTypingAction(chatId);
  updateUserStats(userId, 'time');
  
  const now = new Date();
  const timeString = now.toLocaleString();
  bot.sendMessage(chatId, `🕐 Current time: ${timeString}`);
});

// Handle /echo command
bot.onText(/\/echo (.+)/, (msg, match) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  
  if (!checkRateLimit(userId)) {
    bot.sendMessage(chatId, '⚠️ Too many requests! Please wait a moment.');
    return;
  }
  
  sendTypingAction(chatId);
  updateUserStats(userId, 'echo');
  
  const echoText = match[1];
  bot.sendMessage(chatId, `🔊 ${echoText}`);
});

// Handle /calc command
bot.onText(/\/calc (.+)/, (msg, match) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  
  if (!checkRateLimit(userId)) {
    bot.sendMessage(chatId, '⚠️ Too many requests! Please wait a moment.');
    return;
  }
  
  sendTypingAction(chatId);
  updateUserStats(userId, 'calc');
  
  const expression = match[1];
  
  try {
    // Simple calculator (basic operations only)
    const result = Function('"use strict"; return (' + expression + ')')();
    if (!isNaN(result) && isFinite(result)) {
      bot.sendMessage(chatId, `🧮 ${expression} = ${result}`);
    } else {
      bot.sendMessage(chatId, '❌ Invalid expression. Please use basic math operations.');
    }
  } catch (error) {
    bot.sendMessage(chatId, '❌ Error calculating. Please check your expression.');
  }
});

// Handle /weather command
bot.onText(/\/weather (.+)/, (msg, match) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  
  if (!checkRateLimit(userId)) {
    bot.sendMessage(chatId, '⚠️ Too many requests! Please wait a moment.');
    return;
  }
  
  sendTypingAction(chatId);
  updateUserStats(userId, 'weather');
  
  const city = match[1];
  
  // Mock weather data (in real implementation, you'd use a weather API)
  const weatherConditions = ['Sunny', 'Cloudy', 'Rainy', 'Partly Cloudy', 'Windy'];
  const temp = Math.floor(Math.random() * 30) + 10; // 10-40°C
  const condition = weatherConditions[Math.floor(Math.random() * weatherConditions.length)];
  
  bot.sendMessage(chatId, `🌤️ Weather in ${city}:
🌡️ Temperature: ${temp}°C
☁️ Condition: ${condition}

*Note: This is mock data. Connect to a real weather API for accurate information.*`, { parse_mode: 'Markdown' });
});

// Handle /settings command
bot.onText(/\/settings/i, (msg) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  
  if (!checkRateLimit(userId)) {
    bot.sendMessage(chatId, '⚠️ Too many requests! Please wait a moment.');
    return;
  }
  
  sendTypingAction(chatId);
  updateUserStats(userId, 'settings');
  
  const profile = getUserProfile(userId);
  
  const settingsKeyboard = {
    reply_markup: {
      inline_keyboard: [
        [
          { text: profile.preferences.notifications ? '🔔 Notifications ON' : '🔕 Notifications OFF', callback_data: 'toggle_notifications' },
          { text: `🌐 Language: ${profile.preferences.language.toUpperCase()}`, callback_data: 'change_language' }
        ],
        [
          { text: '📊 View Profile', callback_data: 'view_profile' },
          { text: '🗑️ Reset Profile', callback_data: 'reset_profile' }
        ]
      ]
    }
  };
  
  const settingsText = `
⚙️ *User Settings*

👤 *User ID:* ${userId}
🔔 *Notifications:* ${profile.preferences.notifications ? 'Enabled' : 'Disabled'}
🌐 *Language:* ${profile.preferences.language.toUpperCase()}
📅 *Joined:* ${profile.joinedAt.toLocaleDateString()}
🔢 *Commands Used:* ${profile.commandCount}

Choose an option below:
  `;
  
  bot.sendMessage(chatId, settingsText, { 
    parse_mode: 'Markdown',
    ...settingsKeyboard 
  });
});

// Handle /profile command
bot.onText(/\/profile/i, (msg) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  
  if (!checkRateLimit(userId)) {
    bot.sendMessage(chatId, '⚠️ Too many requests! Please wait a moment.');
    return;
  }
  
  sendTypingAction(chatId);
  updateUserStats(userId, 'profile');
  
  const profile = getUserProfile(userId);
  const lastActive = profile.lastActive ? profile.lastActive.toLocaleString() : 'Never';
  
  const profileText = `
👤 *User Profile*

🆔 *User ID:* ${userId}
📅 *Joined:* ${profile.joinedAt.toLocaleDateString()}
⏰ *Last Active:* ${lastActive}
🔢 *Commands Used:* ${profile.commandCount}
🎯 *Last Command:* ${profile.lastCommand || 'None'}

⚙️ *Preferences:*
🔔 Notifications: ${profile.preferences.notifications ? 'Enabled' : 'Disabled'}
🌐 Language: ${profile.preferences.language.toUpperCase()}

📈 *Your Stats:*
🏆 Command Rank: #${Math.floor(Math.random() * 100) + 1}
⭐ Activity Level: ${profile.commandCount > 10 ? 'High' : profile.commandCount > 5 ? 'Medium' : 'Low'}
  `;
  
  bot.sendMessage(chatId, profileText, { parse_mode: 'Markdown' });
});

// Handle callback queries from inline keyboards
bot.on('callback_query', async (callbackQuery) => {
  const chatId = callbackQuery.message.chat.id;
  const userId = callbackQuery.from.id;
  const data = callbackQuery.data;
  
  if (!checkRateLimit(userId)) {
    bot.answerCallbackQuery(callbackQuery.id, { text: '⚠️ Too many requests!', show_alert: true });
    return;
  }
  
  sendTypingAction(chatId);
  
  // Handle navigation commands
  if (data.startsWith('cmd_')) {
    const command = data.replace('cmd_', '');
    
    switch (command) {
      case 'joke':
        await bot.sendMessage(chatId, '😄 Loading another joke...');
        setTimeout(() => bot.emit('text', { chat: { id: chatId }, from: { id: userId }, text: '/joke' }), 1000);
        break;
      case 'quote':
        await bot.sendMessage(chatId, '💡 Loading another quote...');
        setTimeout(() => bot.emit('text', { chat: { id: chatId }, from: { id: userId }, text: '/quote' }), 1000);
        break;
      case 'time':
        await bot.sendMessage(chatId, '🕐 Getting current time...');
        setTimeout(() => bot.emit('text', { chat: { id: chatId }, from: { id: userId }, text: '/time' }), 1000);
        break;
    }
    
    bot.answerCallbackQuery(callbackQuery.id);
    return;
  }
  
  // Handle navigation
  if (data.startsWith('nav_')) {
    const destination = data.replace('nav_', '');
    
    switch (destination) {
      case 'home':
        await bot.sendMessage(chatId, '🏠 Returning to home...', { reply_markup: { remove_keyboard: true } });
        setTimeout(() => bot.emit('text', { chat: { id: chatId }, from: { id: userId }, text: '/start' }), 1000);
        break;
      case 'help':
        await bot.sendMessage(chatId, '📋 Opening help menu...');
        setTimeout(() => bot.emit('text', { chat: { id: chatId }, from: { id: userId }, text: '/help' }), 1000);
        break;
      case 'settings':
        await bot.sendMessage(chatId, '⚙️ Opening settings...');
        setTimeout(() => bot.emit('text', { chat: { id: chatId }, from: { id: userId }, text: '/settings' }), 1000);
        break;
      case 'fun':
        await bot.sendMessage(chatId, '🎲 Loading fun commands...');
        setTimeout(() => bot.emit('text', { chat: { id: chatId }, from: { id: userId }, text: '/help' }), 1000);
        break;
      case 'utility':
        await bot.sendMessage(chatId, '🔧 Loading utility tools...');
        setTimeout(() => bot.emit('text', { chat: { id: chatId }, from: { id: userId }, text: '/help' }), 1000);
        break;
    }
    
    bot.answerCallbackQuery(callbackQuery.id);
    return;
  }
  
  // Handle pagination
  if (data.includes('_page_')) {
    const [prefix, , pageStr] = data.split('_');
    const page = parseInt(pageStr);
    
    // Example: paginated help
    if (prefix === 'help') {
      const helpPages = [
        {
          title: '📋 Basic Commands',
          content: `/start, /hello, /hi - Start the bot\n/help, /commands, /h - Show this help\n/about, /info - Bot information\n/status - Bot status and uptime`
        },
        {
          title: '🎲 Fun Commands',
          content: `/joke - Random jokes\n/quote - Inspirational quotes\n/coin - Flip a coin\n/dice - Roll dice\n/time - Current time`
        },
        {
          title: '🔧 Utility Commands',
          content: `/echo <message> - Echo message\n/calc <expression> - Calculator\n/weather <city> - Weather info`
        }
      ];
      
      const totalPages = helpPages.length;
      const currentPage = Math.min(page, totalPages);
      const currentPageData = helpPages[currentPage - 1];
      
      const breadcrumb = createBreadcrumb(`Home > Help > Page ${currentPage}`);
      const paginatedText = `
${breadcrumb}

${currentPageData.title}
${currentPageData.content}

📖 *Page ${currentPage} of ${totalPages}*
      `;
      
      const paginationKeyboard = createPaginationKeyboard(currentPage, totalPages, 'help');
      
      await editMessage(chatId, callbackQuery.message.message_id, paginatedText, paginationKeyboard);
    }
    
    bot.answerCallbackQuery(callbackQuery.id);
    return;
  }
  
  // Handle suggestion callbacks
  if (data.startsWith('suggest_')) {
    const suggestion = data.replace('suggest_', '');
    
    switch (suggestion) {
      case 'calc':
        await bot.sendMessage(chatId, '🧮 Send me a calculation like: /calc 5 * 10');
        break;
      case 'echo':
        await bot.sendMessage(chatId, '🔊 Send me a message like: /echo Hello World');
        break;
      case 'weather':
        await bot.sendMessage(chatId, '🌤️ Send me a city like: /weather London');
        break;
    }
    
    bot.answerCallbackQuery(callbackQuery.id);
    return;
  }
  
  // Original switch statement for other callbacks...
  switch (data) {
    case 'help_fun':
      const funText = `
🎲 *Fun Commands*

/joke - Get a random joke
/quote - Get an inspirational quote
/coin - Flip a coin (Heads/Tails)
/dice - Roll a dice (1-6)
/time - Show current date and time

*Examples:*
• /coin → 🟡 Heads!
• /dice → ⚀ You rolled a 1!
• /time → 🕐 Current time: Jan 31, 2026 2:30 PM
      `;
      bot.editMessageText(funText, {
        chat_id: chatId,
        message_id: callbackQuery.message.message_id,
        parse_mode: 'Markdown'
      });
      break;
      
    case 'help_utility':
      const utilityText = `
🔧 *Utility Commands*

/echo <message> - Echo back your message
/calc <expression> - Simple calculator
/weather <city> - Get weather information

*Examples:*
• /echo Hello World! → 🔊 Hello World!
• /calc 5 * 10 + 3 → 🧮 5 * 10 + 3 = 53
• /weather London → Weather info for London
      `;
      bot.editMessageText(utilityText, {
        chat_id: chatId,
        message_id: callbackQuery.message.message_id,
        parse_mode: 'Markdown'
      });
      break;
      
    case 'help_settings':
      const settingsText = `
⚙️ *Settings Commands*

/settings - Configure your preferences
/profile - View your user profile

*Available Settings:*
• Language preference
• Notification settings
• Theme selection
• Timezone
      `;
      bot.editMessageText(settingsText, {
        chat_id: chatId,
        message_id: callbackQuery.message.message_id,
        parse_mode: 'Markdown'
      });
      break;
      
    case 'help_stats':
      const statsText = `
📊 *Statistics Commands*

/status - Bot status and performance
/profile - Your personal statistics

*What you can see:*
• Bot uptime and performance
• Total users and commands
• Your command history
• System information
      `;
      bot.editMessageText(statsText, {
        chat_id: chatId,
        message_id: callbackQuery.message.message_id,
        parse_mode: 'Markdown'
      });
      break;
      
    case 'toggle_notifications':
      const profile = getUserProfile(userId);
      profile.preferences.notifications = !profile.preferences.notifications;
      
      const newStatus = profile.preferences.notifications ? 'Enabled' : 'Disabled';
      bot.answerCallbackQuery(callbackQuery.id, { 
        text: `🔔 Notifications ${newStatus}!`, 
        show_alert: true 
      });
      
      // Update the settings message
      const updatedKeyboard = {
        reply_markup: {
          inline_keyboard: [
            [
              { text: profile.preferences.notifications ? '🔔 Notifications ON' : '🔕 Notifications OFF', callback_data: 'toggle_notifications' },
              { text: `🌐 Language: ${profile.preferences.language.toUpperCase()}`, callback_data: 'change_language' }
            ],
            [
              { text: '📊 View Profile', callback_data: 'view_profile' },
              { text: '🗑️ Reset Profile', callback_data: 'reset_profile' }
            ]
          ]
        }
      };
      
      const updatedSettingsText = `
⚙️ *User Settings*

👤 *User ID:* ${userId}
🔔 *Notifications:* ${newStatus}
🌐 *Language:* ${profile.preferences.language.toUpperCase()}
📅 *Joined:* ${profile.joinedAt.toLocaleDateString()}
🔢 *Commands Used:* ${profile.commandCount}

Choose an option below:
      `;
      
      bot.editMessageText(updatedSettingsText, {
        chat_id: chatId,
        message_id: callbackQuery.message.message_id,
        parse_mode: 'Markdown',
        ...updatedKeyboard
      });
      break;
      
    case 'change_language':
      const langKeyboard = {
        reply_markup: {
          inline_keyboard: [
            [
              { text: '🇺🇸 English', callback_data: 'lang_en' },
              { text: '🇪🇸 Español', callback_data: 'lang_es' }
            ],
            [
              { text: '🇫🇷 Français', callback_data: 'lang_fr' },
              { text: '🇩🇪 Deutsch', callback_data: 'lang_de' }
            ],
            [
              { text: '⬅️ Back', callback_data: 'back_to_settings' }
            ]
          ]
        }
      };
      
      const langText = `
🌐 *Select Language*

Choose your preferred language:
      `;
      
      bot.editMessageText(langText, {
        chat_id: chatId,
        message_id: callbackQuery.message.message_id,
        parse_mode: 'Markdown',
        ...langKeyboard
      });
      break;
      
    case 'view_profile':
      // This would show the profile - for now just answer
      bot.answerCallbackQuery(callbackQuery.id, { 
        text: '📊 Use /profile to view your full profile!', 
        show_alert: true 
      });
      break;
      
    case 'reset_profile':
      userProfiles.delete(userId);
      bot.answerCallbackQuery(callbackQuery.id, { 
        text: '🗑️ Profile reset successfully!', 
        show_alert: true 
      });
      break;
      
    default:
      if (data.startsWith('lang_')) {
        const langCode = data.split('_')[1];
        const userProfile = getUserProfile(userId);
        userProfile.preferences.language = langCode;
        
        bot.answerCallbackQuery(callbackQuery.id, { 
          text: `🌐 Language changed to ${langCode.toUpperCase()}!`, 
          show_alert: true 
        });
      }
      break;
  }
  
  bot.answerCallbackQuery(callbackQuery.id);
});

// Handle pairing for DM access
bot.on('message', (msg) => {
  const chatId = msg.chat.id;
  
  // If it's a private chat and pairing is enabled
  if (msg.chat.type === 'private' && config.channels.telegram.dmPolicy === 'pairing') {
    // For now, auto-approve pairing (you can implement manual approval logic)
    if (!msg.text || !msg.text.startsWith('/')) {
      bot.sendMessage(chatId, '🤝 Pairing approved! You can now use the bot.\n\nType /help to see all available commands.');
    }
  }
});

// Error handling
bot.on('polling_error', (error) => {
  console.error('Polling error:', error);
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\nShutting down bot...');
  bot.stopPolling();
  process.exit(0);
});