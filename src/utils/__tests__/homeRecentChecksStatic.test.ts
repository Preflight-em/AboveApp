import fs from 'fs';
import path from 'path';

describe('Home recent checks UI', () => {
  test('Home no longer renders a recent checks section', () => {
    const homePath = path.join(process.cwd(), 'app/(tabs)/index.tsx');
    const source = fs.readFileSync(homePath, 'utf8');

    expect(source).not.toContain('בדיקות אחרונות');
    expect(source).not.toContain('recentChecks');
    expect(source).not.toContain('lastCheckedLocation');
  });
});
