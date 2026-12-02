module.exports = {
  apps: [
    {
      name: 'romeo-api',
      cwd: '/var/www/romeo-farmstay/apps/api',
      script: 'dist/server.js',
      instances: 2,
      exec_mode: 'cluster',
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'production',
        PORT: 4000,
        RUN_INPROCESS_WORKERS: 'false',
      },
    },
    {
      name: 'romeo-worker',
      cwd: '/var/www/romeo-farmstay/apps/api',
      script: 'dist/worker.js',
      instances: 1,
      exec_mode: 'fork',
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'production',
      },
    },
    {
      name: 'romeo-web',
      cwd: '/var/www/romeo-farmstay/apps/web',
      script: 'node_modules/.bin/next',
      args: 'start -p 3000',
      instances: 1,
      exec_mode: 'fork',
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
};
