const js = require('@eslint/js');
const globals = require('globals');
module.exports = [
    js.configs.recommended,
    {files:['public/**/*.js'],languageOptions:{globals:globals.browser}},
    {files:['public/sw.js'],languageOptions:{globals:globals.serviceworker}},
    // These helpers are serialized and executed inside the CDP tab.
    {files:['tests/browser_network.cjs','tests/browser_swarm.cjs','tests/swarm_evidence.cjs'],
        languageOptions:{globals:{...globals.browser,localVideo:'readonly',link:'readonly',hold:'readonly'}}},
    {files:['server.js','server/**/*.js','tools/**/*.cjs','tests/**/*.{js,cjs}'],
        languageOptions:{sourceType:'commonjs',globals:globals.node}}
];
