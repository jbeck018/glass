// Simplified ESLint configuration for migration - all rules as warnings
module.exports = {
  env: {
    browser: true,
    es2021: true,
    node: true
  },
  parserOptions: {
    ecmaVersion: 2021,
    sourceType: 'module'
  },
  rules: {
    // Turn everything into warnings instead of errors
    'no-unused-vars': 'warn',
    'no-undef': 'warn',
    'no-redeclare': 'warn',
    'no-unreachable': 'warn',
    'no-constant-condition': 'warn',
    'no-empty': 'warn',
    'no-extra-semi': 'warn',
    'no-unexpected-multiline': 'warn',
    'valid-typeof': 'warn',
    'no-regex-spaces': 'warn',
    'no-cond-assign': 'warn',
    'no-constant-binary-expression': 'warn',
    'no-dupe-args': 'warn',
    'no-dupe-keys': 'warn',
    'no-duplicate-case': 'warn',
    'no-ex-assign': 'warn',
    'no-extra-boolean-cast': 'warn',
    'no-func-assign': 'warn',
    'no-inner-declarations': 'warn',
    'no-invalid-regexp': 'warn',
    'no-irregular-whitespace': 'warn',
    'no-obj-calls': 'warn',
    'no-sparse-arrays': 'warn',
    'use-isnan': 'warn'
  }
};