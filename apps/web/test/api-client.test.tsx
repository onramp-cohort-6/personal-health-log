import { describe, expect, it } from 'vitest';
import { apiDelete, apiPost, apiPut, fetcher } from '@/lib/api';
import { apiError, renderPage } from './render';

// An empty page: these tests need only the fake API that comes with it
const fakeApi = (api: Record<string, object>) => renderPage(<p />, { api });

describe('API client', () => {
  it('names the clinic only when the request acts in one', async () => {
    const { requests } = fakeApi({
      'GET /members': {},
      'POST /invitations': {},
    });
    await fetcher('/members');
    await apiPost('/invitations', { email: 'a@example.test' }, 'clinic-1');
    expect(requests).toMatchObject([
      { clinicId: null },
      { clinicId: 'clinic-1', body: { email: 'a@example.test' } },
    ]);
  });

  it('accepts an answer without a body', async () => {
    fakeApi({ 'DELETE /invitations/1': new Response(null, { status: 204 }) });
    await expect(
      apiDelete('/invitations/1', 'clinic-1'),
    ).resolves.toBeUndefined();
  });

  it('throws the message of the API', async () => {
    fakeApi({ 'DELETE /invitations/1': apiError(404, 'Not found') });
    await expect(apiDelete('/invitations/1')).rejects.toMatchObject({
      status: 404,
      message: 'Not found',
    });
  });

  it('sends a PUT with the clinic', async () => {
    const { requests } = fakeApi({ 'PUT /entries/1': { id: '1' } });
    await apiPut('/entries/1', { note: 'Updated' }, 'clinic-1');
    expect(requests).toMatchObject([
      { method: 'PUT', clinicId: 'clinic-1', body: { note: 'Updated' } },
    ]);
  });

  it('hides a server error behind a message for the patient', async () => {
    fakeApi({ 'GET /symptoms': apiError(500, 'Internal server error') });
    await expect(fetcher('/symptoms', 'clinic-1')).rejects.toMatchObject({
      status: 500,
      message: 'Something went wrong. Please try again.',
    });
  });

  it('says a save may have worked when no answer arrives', async () => {
    renderPage(<p />, {
      api: {
        'POST /entries': () => {
          throw new TypeError('Failed to fetch');
        },
      },
    });
    await expect(apiPost('/entries', {}, 'clinic-1')).rejects.toMatchObject({
      status: 0,
      message: 'No answer arrived. The save may have worked.',
    });
  });
});
