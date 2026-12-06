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

    has(url: string): boolean {
        return this.tags.has(EfETagStore.key(url));
    }

    forget(url: string): void {
        this.tags.delete(EfETagStore.key(url));
    }

    /**
     * Forgets every tag. A detail screen calls it before each of its own loads
     * and when it closes: its GET then sets the tag of the copy it shows, which
     * no other GET may move on afterwards (see {@link EfETagInterceptor}).
     */
    clear(): void {
        this.tags.clear();
    }

    /**
     * Sets the tag of every remembered resource that `url` is a sub-resource of
     * (`/api/clients/1` for `/api/clients/1/activation`): a versioned write on a
     * sub-resource raised the record's version, and the open form's next save
     * must send the new one.
     */
    setParents(url: string, etag: string): void {
        const key = EfETagStore.key(url);
        for (const parent of this.tags.keys()) {
            if (key.startsWith(parent + '/')) this.tags.set(parent, etag);
        }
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
 * - a successful `GET` that returns an `ETag` stores it for that URL, unless
 *   one is stored already: the tag describes the copy the open form loaded, and
 *   another part of the page re-reading the record (a shell header, a card
 *   merging one field) must not move it on, or a colleague's save in between
 *   would be overwritten instead of refused. The detail screen clears the tags
 *   before each of its own loads, so its reload takes the current one;
 * - a `PUT`, `PATCH` or `DELETE` to the same URL sends it as `If-Match`,
 *   unless the caller set one;
 * - a successful save that returns the new `ETag` replaces it, so the next
 *   save from the same screen matches; a save that returns none, or a
 *   successful `DELETE`, forgets it (the server still guards the write);
 * - only version tags (`"7"`, `W/"7"`) are kept, never another ETag;
 * - a write (POST, PUT, PATCH, DELETE) to a sub-resource (`PUT /api/clients/1/activation`,
 *   `POST /api/tenant-profile/logo`) that reports a new version updates the
 *   record's tag (`/api/clients/1`); one that reports none leaves it alone;
 * - a write never creates a tag: only a GET does, so a sub-resource's own
 *   answer is not sent back as `If-Match` on its next write.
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
                const header = event.headers.get('ETag')?.trim();
                const etag = header && VERSION_TAG.test(header) ? header : undefined;
                if (request.method === 'GET') {
                    // First read wins: only the open screen's own reload (after clear()) replaces it.
                    if (!etag) this.store.forget(request.url);
                    else if (!this.store.has(request.url)) this.store.set(request.url, etag);
                    return;
                }
                if (!isWrite && request.method !== 'POST') return;
                // A write only refreshes a tag a GET created: a sub-resource's own answer
                // (PUT /activation) is never kept, or the next write there would send it as
                // If-Match long after the record moved on.
                if (request.method === 'DELETE') this.store.forget(request.url);
                else if (this.store.has(request.url)) {
                    // A save that did not report its new version leaves the old tag stale;
                    // echoing it would refuse the user's next save.
                    if (etag) this.store.set(request.url, etag);
                    else this.store.forget(request.url);
                }
                // POST /logo, DELETE /variants/3 or PUT /activation that raised the record's version.
                if (etag) this.store.setParents(request.url, etag);
            }),
        );
    }
}
