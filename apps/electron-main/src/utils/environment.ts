/**
 * Environment utilities for Electron main process
 */

export const isDev = process.env.NODE_ENV === 'development' || !process.env.NODE_ENV;
export const isProd = !isDev;

export const getResourcePath = (relativePath: string): string => {
  const { app } = require('electron');
  if (app.isPackaged) {
    return require('path').join(process.resourcesPath, relativePath);
  }
  return require('path').join(__dirname, '../../../..', relativePath);
};

export const getAppPath = (): string => {
  const { app } = require('electron');
  return app.getAppPath();
};