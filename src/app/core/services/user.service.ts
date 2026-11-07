import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, map, Observable, of, tap, throwError } from 'rxjs';
import { ApiResponse, User, UserRole } from '../models';
import { API_URL } from './api.constants';

export interface NewUser {
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  password: string;
}

@Injectable({ providedIn: 'root' })
export class UserService {
  private readonly http = inject(HttpClient);
  private readonly state = signal<User[]>([]);
  readonly users = this.state.asReadonly();

  load(): Observable<void> {
    return this.http.get<ApiResponse<User[]>>(`${API_URL}/users`).pipe(
      map(({ data }) => data),
      catchError((error: HttpErrorResponse) => error.status === 0 ? of([]) : throwError(() => error)),
      tap((users) => this.state.set(users)),
      map(() => undefined),
    );
  }

  create(value: NewUser): Observable<User> {
    return this.http.post<ApiResponse<User>>(`${API_URL}/users`, value).pipe(
      map(({ data }) => data),
      tap((user) => this.state.update((users) => [...users, user])),
    );
  }

  update(id: string, value: Partial<NewUser>): Observable<User> {
    return this.http.put<ApiResponse<User>>(`${API_URL}/users/${encodeURIComponent(id)}`, value).pipe(
      map(({ data }) => data),
      tap((updated) => this.state.update((users) => users.map((user) => user.id === id ? updated : user))),
    );
  }

  delete(id: string): Observable<void> {
    return this.http.delete<ApiResponse<null>>(`${API_URL}/users/${encodeURIComponent(id)}`).pipe(
      tap(() => this.state.update((users) => users.filter((user) => user.id !== id))),
      map(() => undefined),
    );
  }
}
