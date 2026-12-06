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

    it('sends the ETag of the GET as If-Match on a save to the same resource', () => {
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

    it('never keeps a sub-resource answer, so toggling twice around a parent save is not refused', () => {
        http.put('/api/clients/8/activation', {}).subscribe();
        backend.expectOne('/api/clients/8/activation').flush(null, { headers: { ETag: '"1"' } });

        http.put('/api/clients/8/activation', {}).subscribe();
        expect(backend.expectOne('/api/clients/8/activation').request.headers.has('If-Match')).toBe(false);
    });

    it('gives a POST or DELETE sub-resource version to the open record', () => {
        http.get('/api/tenant-profile').subscribe();
        backend.expectOne('/api/tenant-profile').flush({}, { headers: { ETag: '"4"' } });

        http.post('/api/tenant-profile/logo', {}).subscribe();
        backend.expectOne('/api/tenant-profile/logo').flush({}, { headers: { ETag: '"5"' } });
        http.delete('/api/tenant-profile/logo').subscribe();
        backend.expectOne('/api/tenant-profile/logo').flush(null, { headers: { ETag: '"6"' } });

        http.put('/api/tenant-profile', {}).subscribe();
        expect(backend.expectOne('/api/tenant-profile').request.headers.get('If-Match')).toBe('"6"');
    });

    it('keeps the tag the form loaded when another part of the page reads the record again', () => {
        http.get('/api/Products/1').subscribe();
        backend.expectOne('/api/Products/1').flush({}, { headers: { ETag: '"3"' } });
        // A colleague saved; a card re-reads the record to merge one field into the open form.
        http.get('/api/Products/1').subscribe();
        backend.expectOne('/api/Products/1').flush({}, { headers: { ETag: '"4"' } });

        // The form still holds the copy it loaded at "3", so the server must refuse its save.
        http.put('/api/Products/1', {}).subscribe();
        expect(backend.expectOne('/api/Products/1').request.headers.get('If-Match')).toBe('"3"');
    });

    it("takes the current tag on the screen's own reload, after clear()", () => {
        const store = TestBed.inject(EfETagStore);
        http.get('/api/Products/1').subscribe();
        backend.expectOne('/api/Products/1').flush({}, { headers: { ETag: '"3"' } });

        store.clear();
        http.get('/api/Products/1').subscribe();
        backend.expectOne('/api/Products/1').flush({}, { headers: { ETag: '"4"' } });

        http.put('/api/Products/1', {}).subscribe();
        expect(backend.expectOne('/api/Products/1').request.headers.get('If-Match')).toBe('"4"');
    });
});
