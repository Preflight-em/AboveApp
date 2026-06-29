import fs from 'fs';
import path from 'path';

describe('flight planning registration notice scope', () => {
  test('flight summary does not trigger the missing aircraft registration notice', () => {
    const summarySource = fs.readFileSync(
      path.join(process.cwd(), 'app/flight/summary.tsx'),
      'utf8',
    );

    expect(summarySource).not.toContain('getAddDroneSaveNotices');
    expect(summarySource).not.toContain('getMissingAircraftRegistrationNotice');
    expect(summarySource).not.toContain('validateAircraftRegistrationForFlight');
  });
});
