<?php

// Servidor HTTP minimo local para o teste do dispatch real do webhook
// (C-05/C-09, WH-06). Uso:
//   php webhook-counting-server.php <arquivo-de-log>
// Imprime a porta escolhida em stdout; grava cada caminho requisitado no log
// (uma linha por requisicao) e responde 302 em /redirect (Location para
// /redirect-target) e 200 nos demais caminhos.

$log = $argv[1] ?? '';
if ($log === '') {
    fwrite(STDERR, "log ausente\n");
    exit(2);
}

$server = @stream_socket_server(
    'tcp://127.0.0.1:0',
    $errno,
    $errstr,
    STREAM_SERVER_BIND | STREAM_SERVER_LISTEN
);
if ($server === false) {
    fwrite(STDERR, "falha ao abrir servidor HTTP: {$errstr}\n");
    exit(1);
}

$name = (string) stream_socket_get_name($server, false);
$port = (int) substr($name, strrpos($name, ':') + 1);
fwrite(STDOUT, $port."\n");
fflush(STDOUT);

$deadline = microtime(true) + 25;
while (microtime(true) < $deadline) {
    $conn = @stream_socket_accept($server, 1);
    if ($conn === false) {
        continue;
    }
    stream_set_timeout($conn, 2);
    $raw = '';
    while (!feof($conn) && !str_contains($raw, "\r\n\r\n") && strlen($raw) < 8192) {
        $chunk = fread($conn, 1024);
        if ($chunk === false || $chunk === '') {
            break;
        }
        $raw .= $chunk;
    }

    $requestLine = strtok($raw, "\r\n");
    $path = '/';
    if (is_string($requestLine)) {
        $parts = explode(' ', $requestLine);
        $path = $parts[1] ?? '/';
    }
    file_put_contents($log, $path."\n", FILE_APPEND | LOCK_EX);

    if ($path === '/redirect') {
        $response = "HTTP/1.1 302 Found\r\n"
            ."Location: http://127.0.0.1:{$port}/redirect-target\r\n"
            ."Content-Length: 0\r\nConnection: close\r\n\r\n";
    } else {
        $body = 'ok';
        $response = "HTTP/1.1 200 OK\r\nContent-Length: ".strlen($body)."\r\nConnection: close\r\n\r\n".$body;
    }
    @fwrite($conn, $response);
    @fclose($conn);
}
@fclose($server);
