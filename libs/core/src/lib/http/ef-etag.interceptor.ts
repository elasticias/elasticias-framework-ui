import { HttpEvent, HttpHandler, HttpInterceptor, HttpRequest, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, tap } from 'rxjs';

/**
 * Remembers the `ETag` of each resource the app read, by URL (ADR-074).
 *
 * In memory only: a reload starts empty, and the screen's GET fills it again
 * before any save, so a tag can never outlive the copy it describes.
 */
@Injectable({ providedIn: 'root' })
export class EfETagStore {
    private readonly tags = new Map<string, string>();

    get(url: string): string | undefined {
        return this.tags.get(EfETagStore.key(url));
    }

    set(url: string, etag: string): void {
        this.tags.set(EfETagStore.key(url), etag);
    }

    forget(url: string): void {
        this.tags.delete(EfETagStore.key(url));
    }

    /** The path without query or fragment: `GET /api/x/1?culture=fr` and `PUT /api/x/1` are one resource. */
    static key(url: string): string {
        const cut = url.search(/[?#]/);
        return (cut < 0 ? url : url.slice(0, cut)).replace(/\/+$/, '').toLowerCase();
    }
}

const WRITES = new Set(['PUT', 'PATCH', 'DELETE']);

/** A record version tag (`"7"`, or `W/"7"` after a compressing proxy); any other ETag is not ours to echo. */
const VERSION_TAG = /^(W\/)?"\d+"$/;

/**
 * HTTP conditional requests for versioned records (ADR-074, RFC 9110 §13),
 * with no code in screens or generated clients:
 *
 * - a successful `GET` that returns an `ETag` stores it for that URL;
 * - a `PUT`, `PATCH` or `DELETE` to the same URL sends it as `If-Match`,
 *   unless the caller set one;
 * - a successful save that returns the new `ETag` replaces it, so the next
 *   save from the same screen matches; a save that returns none, or a
 *   successful `DELETE`, forgets it (the server still guards the write);
 * - only version tags (`"7"`, `W/"7"`) are kept, never another ETag.
 *
 * A save refused because the record changed meanwhile comes back as
 * `412 Precondition Failed` with rule code `BR_FW_0001`, which
 * `AbstractDetailScreenV2` offers to reload.
 *
 * Register it with the app's other class interceptors:
 * `{ provide: HTTP_INTERCEPTORS, useClass: EfETagInterceptor, multi: true }`.
 * The server must expose `ETag` to the client (same origin, or CORS
 * `Access-Control-Expose-Headers: ETag`).
 */
@Injectable()
export class EfETagInterceptor implements HttpInterceptor {
    private readonly store = inject(EfETagStore);

    intercept(request: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
        const isWrite = WRITES.has(request.method);
        const stored = isWrite ? this.store.get(request.url) : undefined;
        const outgoing = stored && !request.headers.has('If-Match')
            ? request.clone({ setHeaders: { 'If-Match': stored } })
            : request;

        return next.handle(outgoing).pipe(
            tap(event => {
                if (!(event instanceof HttpResponse) || !event.ok) return;
                if (request.method !== 'GET' && !isWrite) return;
                const etag = event.headers.get('ETag');
                if (request.method !== 'DELETE' && etag && VERSION_TAG.test(etag.trim())) {
                    this.store.set(request.url, etag.trim());
                } else {
                    // Deleted, unversioned, or a save that did not report its new version: the
                    // old tag is stale now, and echoing it would refuse the user's next save.
                    this.store.forget(request.url);
                }
            }),
        );
    }
}
