import '@testing-library/jest-dom';

function normalizeColor(color) {
  const style = new CSSStyleDeclaration();
  style.color = color;
  return style.color;
}

expect.extend({
  toMatchColor(received, expected) {
    const pass = normalizeColor(received) === normalizeColor(expected);

    return {
      pass,
      message: () => `expected ${received} ${pass ? 'not ' : ''}to match ${expected}`,
    };
  },
});

beforeEach(() => {
  document.body.innerHTML = '';
});
