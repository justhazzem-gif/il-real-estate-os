# Manual QA Guide

This guide is for simple non-technical release checking.

## Before You Start

1. Open the app in the browser.
2. Confirm the login page loads.
3. Open browser DevTools if available.

## Director Login

1. Log in as the director account.
2. Confirm the dashboard opens.
3. Confirm there are no red console errors.
4. Confirm there are no failed network requests.

## Sales Login

1. Log out.
2. Log in as a sales account.
3. Confirm the sales view opens normally.
4. Confirm there are no red console errors.
5. Confirm there are no failed network requests.

## Main Navigation Checks

Open each of these pages and confirm they load normally:

1. Daily Center
2. Clients
3. Pipeline
4. Units
5. Alerts
6. Files
7. Sales Profile

## Client Workflow

1. Add a new client.
2. Save the client successfully.
3. Try to create the same client again with the same phone number.
4. Confirm duplicate protection appears.

## Pipeline Workflow

1. Open Pipeline.
2. Move a client to another stage if available.
3. Confirm the change is saved.

## CSV Export

1. Open Clients.
2. Press the CSV export button.
3. Confirm the file downloads successfully.

## File and Image Checks

1. Upload a profile image.
2. Upload a cover image.
3. Open Files.
4. Confirm uploaded files appear correctly.
5. Confirm previews/downloads work for authorized users.

## Alerts and Activity

1. Open Daily Center.
2. Open Alerts.
3. Confirm data appears without visible errors.

## Console and Network Check

While testing:

1. Check browser console for red errors.
2. Check browser network tab for failed requests.
3. Note any page that loads partially, shows blank data, or fails to save changes.

## What to Record

If you find an issue, record:

1. Page name
2. Action performed
3. Expected result
4. Actual result
5. Screenshot if possible
