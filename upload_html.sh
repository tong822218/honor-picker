#!/usr/bin/expect -f
set timeout 30
spawn scp -o StrictHostKeyChecking=no index.html root@106.54.200.27:/var/www/honor-picker/
expect "password:"
send "ltt087FY\r"
expect eof
