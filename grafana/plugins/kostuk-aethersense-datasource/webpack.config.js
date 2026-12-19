const path = require('node:path');

module.exports = {
  mode: 'production',
  entry: './src/module.ts',
  output: {
    filename: 'module.js',
    path: path.resolve(__dirname, 'dist'),
    libraryTarget: 'amd',
  },
  externals: ['react', 'react-dom', '@grafana/data', '@grafana/ui', '@grafana/runtime'],
};
