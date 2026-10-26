// Google Sheets and Apps Script Web App Integration Service

export const DEFAULT_SPREADSHEET_ID = '1O6Yqy5cCgGn_RbixEvQUpC75Vg4uU1uH5AGMBiJQP-0';
export const DEFAULT_WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbxVPCdFhsRVCehOkIF4x_nzt1afvhpuTMP01JLQyP7GU1-TGWSxdFJK7LpFcMyV4r4/exec';

export function getSpreadsheetId(): string {
  return localStorage.getItem('nexus_config_spreadsheet_id') || DEFAULT_SPREADSHEET_ID;
}

export function setSpreadsheetId(id: string): void {
  localStorage.setItem('nexus_config_spreadsheet_id', id.trim());
}

export function getWebAppUrl(): string {
  return localStorage.getItem('nexus_config_webapp_url') || DEFAULT_WEB_APP_URL;
}

export function setWebAppUrl(url: string): void {
  localStorage.setItem('nexus_config_webapp_url', url.trim());
}

export interface ConnectionTestResult {
  ok: boolean;
  status: number;
  message: string;
  details?: string;
}

/**
 * Tests if the Google Apps Script Web App URL is accessible and callable.
 * Detects HTTP 403 Forbidden (common when 'Who has access' is not set to 'Anyone').
 */
export async function testWebAppConnection(targetUrl?: string): Promise<ConnectionTestResult> {
  const url = (targetUrl || getWebAppUrl()).trim();
  if (!url) {
    return {
      ok: false,
      status: 0,
      message: 'Web App URL is empty. Please enter your deployed Google Apps Script URL.'
    };
  }

  try {
    const res = await fetch(url, {
      method: 'GET',
      mode: 'cors'
    });

    if (res.status === 403) {
      return {
        ok: false,
        status: 403,
        message: 'HTTP 403 Forbidden: Apps Script access is restricted.',
        details: 'Google rejected this request. In Apps Script, click Deploy > Manage deployments, edit your deployment, and ensure "Who has access" is set to "Anyone".'
      };
    }

    if (res.ok) {
      return {
        ok: true,
        status: res.status,
        message: 'Connection successful! Web App is active and responsive.'
      };
    }

    return {
      ok: false,
      status: res.status,
      message: `Web App returned HTTP ${res.status} (${res.statusText || 'Error'}).`
    };
  } catch (error: any) {
    // If standard CORS fetch failed, try a lightweight ping or check
    return {
      ok: false,
      status: 0,
      message: 'Failed to connect to Web App endpoint.',
      details: error?.message || 'CORS or Network error. Make sure the Web App is deployed with access set to "Anyone".'
    };
  }
}

/**
 * FETCHES data from a Google Sheet tab using Google Visualization API.
 * Requires the Google Sheet to be shared as "Anyone with the link can view".
 */
export async function fetchSheetData(sheetName: string): Promise<any[]> {
  const spreadsheetId = getSpreadsheetId();
  const url = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(sheetName)}`;
  
  try {
    const response = await fetch(url, { 
      mode: 'cors',
      cache: 'no-store'
    });

    if (!response.ok) {
      return [];
    }

    const text = await response.text();
    // Strip the Google Visualization API wrapper: /*O_o*/google.visualization.Query.setResponse(...)
    const match = text.match(/google\.visualization\.Query\.setResponse\(([\s\S\w]+)\)/);
    if (!match) {
      return [];
    }
    
    const json = JSON.parse(match[1]);
    const table = json.table;
    if (!table || !table.cols) return [];

    const cols = table.cols.map((c: any) => (c.label || '').trim() || 'col');
    
    const rows = table.rows.map((r: any) => {
      const rowObj: any = {};
      if (r.c) {
        r.c.forEach((cell: any, i: number) => {
          const key = cols[i];
          if (key) {
            rowObj[key] = cell ? cell.v : null;
          }
        });
      }
      return rowObj;
    });
    
    return rows;
  } catch (error) {
    console.warn(`Sync unavailable for [${sheetName}]: Offline or Invalid Spreadsheet ID.`);
    return [];
  }
}

/**
 * Sinks data rows to the Google Sheet tab via the Google Apps Script Web App.
 * Uses text/plain to avoid CORS preflight OPTIONS rejection from Google's servers.
 */
export async function pushDataToSheet(sheetName: string, data: any[]): Promise<{ success: boolean; message?: string }> {
  const webAppUrl = getWebAppUrl();
  if (!webAppUrl || webAppUrl.trim() === '') {
    return { success: false, message: 'Google Apps Script Web App URL is not set.' };
  }

  const payload = JSON.stringify({
    action: 'syncSheet',
    sheetName,
    data,
    timestamp: Date.now()
  });

  try {
    // Mode no-cors with text/plain is the standard browser pattern for Google Apps Script Web Apps.
    // It delivers the payload directly to Apps Script's doPost(e) without failing CORS preflight.
    await fetch(webAppUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      body: payload
    });

    return { success: true };
  } catch (error: any) {
    console.error(`Error syncing sheet ${sheetName}:`, error);
    return { success: false, message: error?.message || 'Network error pushing data to sheet' };
  }
}

/**
 * Clean, production-ready Google Apps Script for Code.gs.
 * Can be copied directly by the user into Extensions > Apps Script in Google Sheets.
 */
export const APPS_SCRIPT_CODE = `/**
 * NEXUS SUPPLY CHAIN - GOOGLE APPS SCRIPT WEB APP BRIDGE
 * 
 * 1. Open your Google Spreadsheet:
 *    Extensions > Apps Script
 * 2. Replace all code in Code.gs with this script.
 * 3. Click Save (disk icon).
 * 4. Click "Deploy" > "New deployment".
 * 5. Choose Type: "Web app".
 * 6. Configuration:
 *    - Description: "Nexus Sync Bridge"
 *    - Execute as: "Me" (your Google account)
 *    - Who has access: "Anyone"  <-- CRITICAL! Must be "Anyone" so the app can save data.
 * 7. Click "Deploy", authorize permissions, then copy the Web App URL (.exec)
 * 8. Paste the Web App URL into the Database page in Nexus.
 */

function doGet(e) {
  return ContentService.createTextOutput(JSON.stringify({
    status: "ok",
    message: "Nexus Supply Chain Bridge is online",
    time: new Date().toISOString()
  })).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  var hasLock = lock.tryLock(30000);
  if (!hasLock) {
    return ContentService.createTextOutput(JSON.stringify({
      status: "error",
      message: "Server busy, lock could not be obtained."
    })).setMimeType(ContentService.MimeType.JSON);
  }

  try {
    if (!e || !e.postData || !e.postData.contents) {
      throw new Error("No postData content received");
    }

    var payload = JSON.parse(e.postData.contents);
    var sheetName = payload.sheetName;
    var rows = payload.data || [];

    if (!sheetName) {
      throw new Error("Missing sheetName parameter");
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
    }

    if (!rows || rows.length === 0) {
      return ContentService.createTextOutput(JSON.stringify({
        status: "success",
        sheet: sheetName,
        rowsSaved: 0
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // Determine existing headers
    var headers = [];
    var lastCol = sheet.getLastColumn();
    if (lastCol > 0) {
      var headerRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
      headers = headerRow.map(function(h) { return String(h).trim(); }).filter(function(h) { return h.length > 0; });
    }

    // Accumulate all keys across incoming rows
    var allKeys = {};
    headers.forEach(function(h) { allKeys[h] = true; });
    rows.forEach(function(row) {
      Object.keys(row).forEach(function(k) { allKeys[k] = true; });
    });
    headers = Object.keys(allKeys);

    // Write header row
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);

    // Format all rows
    var matrix = rows.map(function(row) {
      return headers.map(function(header) {
        var val = row[header];
        if (val === undefined || val === null) return "";
        return val;
      });
    });

    // Clear old data rows
    var lastRow = sheet.getLastRow();
    if (lastRow > 1) {
      sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).clearContent();
    }

    // Write all data rows
    if (matrix.length > 0) {
      sheet.getRange(2, 1, matrix.length, headers.length).setValues(matrix);
    }

    return ContentService.createTextOutput(JSON.stringify({
      status: "success",
      sheet: sheetName,
      rowsSaved: matrix.length
    })).setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      status: "error",
      error: err.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}
`;
