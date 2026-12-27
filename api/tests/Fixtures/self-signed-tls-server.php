<?php

// Servidor TLS minimo com certificado self-signed para o teste de C-05/WH-06
// (rejeicao de certificado invalido com verify_ssl=true). Uso:
//   php self-signed-tls-server.php <pem-com-cert-e-chave>
// Imprime a porta escolhida em stdout e atende conexoes ate ser encerrado.

$pem = $argv[1] ?? '';
if ($pem === '' || !is_file($pem)) {
    fwrite(STDERR, "pem ausente\n");
    exit(2);
}

$ctx = stream_context_create([
    'ssl' => [
        'local_cert'        => $pem,
        'allow_self_signed' => true,
        'verify_peer'       => false,
        'verify_peer_name'  => false,
    ],
]);

$server = @stream_socket_server(
    'tls://127.0.0.1:0',
    $errno,
    $errstr,
    STREAM_SERVER_BIND | STREAM_SERVER_LISTEN,
    $ctx
);
if ($server === false) {
    fwrite(STDERR, "falha ao abrir servidor TLS: {$errstr}\n");
    exit(1);
}

$name = stream_socket_get_name($server, false);
$port = (int) substr((string) $name, strrpos((string) $name, ':') + 1);
fwrite(STDOUT, $port."\n");
fflush(STDOUT);

$deadline = microtime(true) + 20;
while (microtime(true) < $deadline) {
    $conn = @stream_socket_accept($server, 1);
    if ($conn !== false) {
        @fwrite($conn, "HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok");
        @fclose($conn);
    }
}
@fclose($server);
