import '../src/docu.js';

test('DOM attribute aliases work', () => {
  const div = (
    <div class="foo"></div>
  );

  expect(div.className).toBe('foo');
});
