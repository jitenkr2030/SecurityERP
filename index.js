'use strict';

var F = require('total4');

F.config('config');

F.http('release', {
    port: process.env.PORT || F.config('port') || 3000,
    ip: '0.0.0.0'
});
