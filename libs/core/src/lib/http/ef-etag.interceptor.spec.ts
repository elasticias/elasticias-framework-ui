import { HTTP_INTERCEPTORS, HttpClient, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { EfETagInterceptor, EfETagStore } from './ef-etag.interceptor';

describe('EfETagInterceptor', () => {
    let http: HttpClient;
    let backend: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(withInterceptorsFromDi()),
                provideHttpClientTesting(),
                { provide: HTTP_INTERCEPTORS, useClass: EfETagInterceptor, multi: true },
            ],
        });
        http = TestBed.inject(HttpClient);
        backend = TestBed.inject(HttpTestingController);
    });

    afterEach(() => backend.verify());

    it('sends the ETag of the last GET as If-Match on a save to the same resource', () => {
        http.get('/api/Products/1?culture=fr').subscribe();
        backend.expectOne('/api/Products/1?culture=fr').flush({}, { headers: { ETag: '"3"' } });

        http.put('/api/Products/1', {}).subscribe();
        const save = backend.expectOne('/api/Products/1');
        expect(save.request.headers.get('If-Match')).toBe('"3"');
        save.flush(null, { headers: { ETag: '"4"' } });

        http.put('/api/Products/1', {}).subscribe();
        const again = backend.expectOne('/api/Products/1');
        expect(again.request.headers.get('If-Match')).toBe('"4"');
        again.flush(null, { headers: { ETag: 'W/"5"' } });

        http.put('/api/Products/1', {}).subscribe();
        const weak = backend.expectOne('/api/Products/1');
        expect(weak.request.headers.get('If-Match')).toBe('W/"5"');
        weak.flush(null);
    });

    it('forgets the tag after a save that reports no new version, so the next save is not refused', () => {
        http.get('/api/Clients/3').subscribe();
        backend.expectOne('/api/Clients/3').flush({}, { headers: { ETag: '"1"' } });

        http.put('/api/Clients/3', {}).subscribe();
        backend.expectOne('/api/Clients/3').flush(null);

        http.put('/api/Clients/3', {}).subscribe();
        expect(backend.expectOne('/api/Clients/3').request.headers.has('If-Match')).toBe(false);
    });

    it('never keeps an ETag that is not a version', () => {
        http.get('/api/Files/logo').subscribe();
        backend.expectOne('/api/Files/logo').flush({}, { headers: { ETag: '"d41d8cd98f00"' } });

        http.put('/api/Files/logo', {}).subscribe();
        expect(backend.expectOne('/api/Files/logo').request.headers.has('If-Match')).toBe(false);
    });

    it('sends nothing for a resource it never read, and keeps a caller If-Match', () => {
        http.put('/api/Products/9', {}).subscribe();
        expect(backend.expectOne('/api/Products/9').request.headers.has('If-Match')).toBe(false);

        http.get('/api/Products/2').subscribe();
        backend.expectOne('/api/Products/2').flush({}, { headers: { ETag: '"1"' } });
        http.put('/api/Products/2', {}, { headers: { 'If-Match': '"7"' } }).subscribe();
        expect(backend.expectOne('/api/Products/2').request.headers.get('If-Match')).toBe('"7"');
    });

    it('keeps the old tag after a refused save, and forgets it after a delete', () => {
        const store = TestBed.inject(EfETagStore);
        http.get('/api/Pages/5').subscribe();
        backend.expectOne('/api/Pages/5').flush({}, { headers: { ETag: '"2"' } });

        http.put('/api/Pages/5', {}).subscribe({ error: () => undefined });
        backend.expectOne('/api/Pages/5').flush({ ruleCode: 'BR_FW_0001' }, { status: 412, statusText: 'Precondition Failed' });
        expect(store.get('/api/Pages/5')).toBe('"2"');

        http.delete('/api/Pages/5').subscribe();
        backend.expectOne('/api/Pages/5').flush(null);
        expect(store.get('/api/Pages/5')).toBeUndefined();
    });

    it('updates the record tag after a versioned sub-resource write, and keeps it after an unversioned one', () => {
        http.get('/api/clients/7').subscribe();
        backend.expectOne('/api/clients/7').flush({}, { headers: { ETag: '"2"' } });

        http.post('/api/clients/7/image', {}).subscribe();
        backend.expectOne('/api/clients/7/image').flush(null);
        http.put('/api/clients/7/activation', {}).subscribe();
        backend.expectOne('/api/clients/7/activation').flush(null, { headers: { ETag: '"3"' } });

        http.put('/api/clients/7', {}).subscribe();
        expect(backend.expectOne('/api/clients/7').request.headers.get('If-Match')).toBe('"3"');
        expect(TestBed.inject(EfETagStore).get('/api/clients/70')).toBeUndefined();
    });
});
