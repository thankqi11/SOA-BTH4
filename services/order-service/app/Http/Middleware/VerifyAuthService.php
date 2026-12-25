<?php

namespace App\Http\Middleware;

use App\Services\RemoteServices;
use Closure;
use Illuminate\Http\Request;

class VerifyAuthService
{
    public function handle(Request $request, Closure $next)
    {
        if (!preg_match('/^Bearer [^\s,]+$/iD', $request->header('Authorization', ''))) {
            abort(401, 'Cần có Bearer token của BTH2.', ['WWW-Authenticate' => 'Bearer']);
        }

        $user = app(RemoteServices::class)->authenticate();
        $request->setUserResolver(fn () => $user);

        return $next($request);
    }
}
