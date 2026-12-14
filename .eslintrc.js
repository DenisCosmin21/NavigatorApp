module.exports = {
  root: true,
  extends: '@react-native',
  overrides: [
    {
      files: ['worker/**/*.js'],
      env: {
        node: true,
        es2022: true,
      },
      globals: {
        atob: 'readonly',
        btoa: 'readonly',
        crypto: 'readonly',
        fetch: 'readonly',
        Request: 'readonly',
        Response: 'readonly',
        TextDecoder: 'readonly',
        TextEncoder: 'readonly',
      },
    },
    {
      files: ['functions/**/*.js'],
      env: {
        node: true,
        es2022: true,
      },
    },
  ],
};
