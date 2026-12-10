import { Ratelimit } from '@upstash/ratelimit';
import { redis } from './redis';
export const limiter = new Ratelimit({redis,limiter:Ratelimit.slidingWindow(30,'1 m'),prefix:'miniaventura:rate:v1'});
