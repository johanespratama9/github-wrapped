const path = require('path');

module.exports = {
  apps: [
    {
      name: 'github-wrapped',
      cwd: path.join(__dirname, 'server'),
      script: './src/server.js',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '400M',
      env: {
        NODE_ENV: 'production',
        PORT: 3020,
      },
    },
  ],
};
