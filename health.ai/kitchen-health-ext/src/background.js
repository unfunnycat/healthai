import { handleMessage, removeTabResult } from './lib/messaging';

chrome.runtime.onMessage.addListener(handleMessage);
chrome.tabs.onRemoved.addListener(removeTabResult);
