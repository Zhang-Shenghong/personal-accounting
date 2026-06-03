/**
 * storage.js — Data operations via HTTP fetch to the local server.
 * Same API surface as before, just using REST instead of Electron IPC.
 */

const API_BASE = 'http://localhost:3456/api';

async function getAllRecords() {
  const res = await fetch(`${API_BASE}/records`);
  const data = await res.json();
  return data.records.map(r => ({
    ...r,
    datetime: new Date(r.datetime),
    createdAt: new Date(r.createdAt),
    updatedAt: new Date(r.updatedAt)
  }));
}

async function addRecord(record) {
  const stored = {
    ...record,
    id: crypto.randomUUID ? crypto.randomUUID() : (Date.now().toString(36) + Math.random().toString(36).slice(2, 10)),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    datetime: record.datetime instanceof Date
      ? record.datetime.toISOString()
      : record.datetime
  };
  const res = await fetch(`${API_BASE}/records`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(stored)
  });
  return await res.json();
}

async function updateRecord(id, updates) {
  if (updates.datetime instanceof Date) {
    updates.datetime = updates.datetime.toISOString();
  }
  const res = await fetch(`${API_BASE}/records/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates)
  });
  return await res.json();
}

async function deleteRecord(id) {
  const res = await fetch(`${API_BASE}/records/${encodeURIComponent(id)}`, {
    method: 'DELETE'
  });
  return await res.json();
}

async function getConfig() {
  const res = await fetch(`${API_BASE}/config`);
  return await res.json();
}

async function updateConfig(config) {
  const res = await fetch(`${API_BASE}/config`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config)
  });
  return await res.json();
}

async function exportCSV() {
  const res = await fetch(`${API_BASE}/export`, { method: 'POST' });
  return await res.json();
}
