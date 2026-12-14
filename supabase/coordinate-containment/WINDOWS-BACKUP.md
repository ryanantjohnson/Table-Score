# Windows backup for the permanent coordinate privacy migration

Use your Lenovo with BitLocker (or another trusted encrypted volume), PostgreSQL's Windows command-line tools, [Gpg4win](https://www.gpg4win.org/) and PowerShell 7. Use a local folder outside OneDrive, Documents sync and Git. This is a scoped ratings backup. It works before or after temporary containment by selecting the original table. It stops if the permanent privacy migration is already installed. It does not change production.

1. Open Kleopatra. Create an owner-controlled OpenPGP certificate with an RSA encryption-capable subkey and a strong passphrase, or use your existing compatible certificate. In Kleopatra select **Export** and save the public certificate as `owner-public.asc`. Keep its private-key backup separately under your control. Never send the private key or database password in chat.
2. In the production Supabase dashboard for `jyojnjkpwhwzgarfpepm`, open **Connect**. On a typical Windows network use **Session pooler** on port 5432. Use the dashboard's PostgreSQL connection URL without its password and configure the Supabase CA certificate as applicable for TLS verification. You will type the production database password at the `psql` prompt. The public project API key is not the database password.
3. Save `windows-scoped-export.sql` and `owner-public.asc` in your private folder. In PowerShell 7 run this block. It sends only an encrypted result to disk and refuses to overwrite an existing backup.

   ```powershell
   Set-Location C:\Private-TableRec-Backup
   $dsn = Read-Host 'Session-pooler URL without the password'
   $env:PGSSLMODE = 'verify-full'
   # Set to the approved CA PEM downloaded from the Supabase dashboard.
   $env:PGSSLROOTCERT = 'C:\Private-TableRec-Backup\supabase-ca.crt'
   $publicKey = Get-Content .\owner-public.asc -Raw
   $file = 'ratings-' + [DateTime]::UtcNow.ToString('yyyyMMddTHHmmssZ') + '.asc'
   if (Test-Path $file) { throw 'Backup filename already exists' }
   psql -X -q -A -t -W --set=ON_ERROR_STOP=1 --set "owner_public_key=$publicKey" --dbname $dsn --file .\windows-scoped-export.sql --output $file
   if ($LASTEXITCODE -ne 0 -or !(Test-Path $file) -or (Get-Item $file).Length -eq 0) {
       throw 'Export did not complete. Do not use this output as a backup.'
   }
   if ((Get-Content $file -TotalCount 1) -ne '-----BEGIN PGP MESSAGE-----') {
       throw 'The output is not an OpenPGP archive.'
   }
   Get-FileHash $file -Algorithm SHA256
   Remove-Variable dsn,publicKey
   ```

4. Disconnect the Lenovo from the network. Use the **same** PowerShell session or set `$file` to your archive filename. This check decrypts to memory and displays totals only. Keep the encrypted file, its checksum and the exact private schema baseline in owner-controlled storage.

   ```powershell
   $plain = gpg --quiet --decrypt $file | Out-String
   if ($LASTEXITCODE -ne 0) { throw 'Decryption failed' }
   try {
       $backup = $plain | ConvertFrom-Json
       $rows = @($backup.rating_rows)
       $verified = @($rows | Where-Object { $_.verified_visit -eq $true }).Count
       $evidence = @($rows | Where-Object {
           $null -ne $_.visit_latitude -or $null -ne $_.visit_longitude
       }).Count
       if (!$rows.Count -or @($rows.id | Sort-Object -Unique).Count -ne $rows.Count -or
           $rows.Count -ne $backup.ratings -or $verified -ne $backup.verified -or
           $evidence -ne $backup.evidence_rows) { throw 'Backup integrity check failed' }
       [pscustomobject]@{
           BackupUtc = $backup.captured_at
           VerifiedOfflineUtc = [DateTime]::UtcNow.ToString('o')
           Ratings = $rows.Count
           Verified = $verified
           EvidenceRows = $evidence
       }
   } finally {
       Remove-Variable plain,backup,rows -ErrorAction SilentlyContinue
   }
   ```

Share only the timestamps and totals, never the output archive, private key, or production rows in chat. Completing the export is not deployment approval. Close PowerShell afterward.
