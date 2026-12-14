module.exports = {
  preset: '@react-native/jest-preset',
  // functions/ and worker/ have their own node:test suites (npm test in each folder).
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/functions/', '<rootDir>/worker/'],
};
