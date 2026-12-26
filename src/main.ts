import { createLoans } from './loans.ts';
import { createApp } from './server.ts';

const port = Number(process.env.PORT ?? 3000);
createApp(createLoans()).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}`));
