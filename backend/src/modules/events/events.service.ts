import { Injectable } from '@nestjs/common';
import { Subject, Observable } from 'rxjs';
import { map } from 'rxjs/operators';

@Injectable()
export class EventsService {
  private eventsSubject = new Subject<any>();

  emit(data: any) {
    this.eventsSubject.next(data);
  }

  getEvents(): Observable<any> {
    return this.eventsSubject.asObservable().pipe(
        map(data => ({ data }))
    );
  }
}