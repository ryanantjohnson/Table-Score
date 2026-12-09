# Deploy the TableRec LLC website to Porkbun

This branch contains the marketing website only. The `site/` directory is the public document root. The existing app and legal document are served separately.

1. Sign in to Porkbun and open **Account → Domain Management → tablerec.co → Static Hosting** under the **Website** column. Confirm that this is the existing site, and check **GitHub Connect** for any active publishing integration before editing. Keep the existing domain, DNS and mail settings.
2. Open **Simple Editor** and download or copy the current `index.html` and `style.css` as a rollback backup. You can also use the hosting credentials under **Publishing → FTP Credentials** and download those two files through your FTP client.
3. In the existing document root, create the directory `support` and upload `site/support/index.html` as `support/index.html`. In Simple Editor, create the file, choose **Disable Visual Editor**, paste the HTML, and save. Replace the root `style.css` and `index.html` with the corresponding files from `site/`. The three changes are listed below. The existing assets and mission download are included in the branch for completeness and can stay in place.
4. In a signed-out browser, open `https://tablerec.co/support` directly and confirm the page displays **Customer support** and the email link. The host may normalize the trailing slash. Check the home page, About and Support navigation, Privacy Policy and Terms links, and mission download. Send a test message from a separate email account and verify receipt in the support mailbox.
5. If rollback is needed, restore the two backed-up root files and remove the newly added `support/index.html`. Keep all other hosted files in place.

| Source | Remote path |
| --- | --- |
| `site/support/index.html` | `/support/index.html` |
| `site/style.css` | `/style.css` |
| `site/index.html` | `/index.html` |

Porkbun documents this directory-based routing and its publishing tools in [Vanity URLs](https://kb.porkbun.com/article/168-how-to-create-a-vanity-url-in-static-hosting) and [Static Hosting FTP](https://kb.porkbun.com/article/238-how-to-connect-to-porkbuns-static-hosting-with-an-ftp-client-like-filezilla).
