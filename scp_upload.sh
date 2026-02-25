#!/usr/bin/expect -f
set timeout 60
spawn scp -o StrictHostKeyChecking=no index.html style.css app.js root@106.54.200.27:/var/www/honor-picker/
expect {
    "password:" {
        send "ltt087FY\r"
        expect eof
    }
    eof
}
