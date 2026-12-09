import { HttpErrorResponse } from '@angular/common/http';
import { apiErrorMessage } from './api-error';

describe('apiErrorMessage', () => {
  it('explains how to recover when the backend cannot be reached', () => {
    const message = apiErrorMessage(new HttpErrorResponse({ status: 0, statusText: 'Unknown Error' }));

    expect(message).toContain('npm run server');
  });

  it('uses the API error message when the server responds', () => {
    const message = apiErrorMessage(new HttpErrorResponse({
      status: 409,
      error: { error: { message: 'Administrator setup has already been completed.' } },
    }));

    expect(message).toBe('Administrator setup has already been completed.');
  });
});
