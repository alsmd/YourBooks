const target = process.env.YOURBOOKS_API_URL || 'http://localhost:5080';

module.exports = {
  '/api/**': {
    target,
    changeOrigin: true,
    secure: target.startsWith('https:'),
  },
};
