import fs from 'fs';
import path from 'path';

describe('flight planning registration notice scope', () => {
  test('flight planning screens do not trigger the Add Drone missing-registration notice', () => {
    const flightDir = path.join(process.cwd(), 'app/flight');
    const flightSources = fs
      .readdirSync(flightDir)
      .filter((file) => file.endsWith('.tsx'))
      .map((file) => fs.readFileSync(path.join(flightDir, file), 'utf8'))
      .join('\n');

    expect(flightSources).not.toContain('getAddDroneSaveNotices');
    expect(flightSources).not.toContain('getMissingAircraftRegistrationNotice');
    expect(flightSources).not.toContain('submitAddDroneForm');
  });
});
