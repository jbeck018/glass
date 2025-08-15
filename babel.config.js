/**
 * Babel Configuration for MindStream Glass Tests
 * Enables ES6+ features and TypeScript support in Jest test environment
 */

module.exports = {
  presets: [
    [
      '@babel/preset-env',
      {
        targets: {
          node: 'current'
        }
      }
    ],
    [
      '@babel/preset-typescript',
      {
        allowDeclareFields: true
      }
    ]
  ],
  plugins: [
    '@babel/plugin-proposal-class-properties',
    '@babel/plugin-transform-runtime'
  ],
  env: {
    test: {
      presets: [
        [
          '@babel/preset-env',
          {
            targets: {
              node: 'current'
            }
          }
        ],
        [
          '@babel/preset-typescript',
          {
            allowDeclareFields: true
          }
        ]
      ]
    }
  }
};