import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.ts';
import { loadConfig } from './config.ts';

const config = loadConfig(process.env);
const app = await NestFactory.create(AppModule.register(config));
app.setGlobalPrefix('api');
app.enableShutdownHooks();
await app.listen(config.API_PORT);
console.log(`API listening on http://localhost:${String(config.API_PORT)}/api`);
