const R = '/home/user/-/seven-fronts', es = require(R + '/node_modules/esbuild'), path = require('path');
const E = path.resolve(__dirname, '..');
es.buildSync({ entryPoints: [E + '/viewer/viewer.src.js'], bundle: true, outfile: E + '/viewer/viewer.js', format: 'iife', nodePaths: [R + '/node_modules'], logLevel: 'warning' });
console.log('viewer built');
