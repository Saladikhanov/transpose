import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.ts';
import { loadConfig } from './config.ts';
import { configureApp } from './configure-app.ts';

const config = loadConfig(process.env);
const app = configureApp(await NestFactory.create(AppModule.register(config)));
await app.listen(config.API_PORT);
console.log(`API listening on http://localhost:${String(config.API_PORT)}/api`);
