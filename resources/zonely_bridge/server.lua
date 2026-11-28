local function validNonce(value)
    return type(value) == 'string' and #value == 32 and value:match('^[0-9a-f]+$') ~= nil
end

local function acknowledge(nonce, action)
    print(('ZONELY_ACK %s %s %d'):format(nonce, action, GetNumPlayers()))
end

RegisterCommand('zonely_status', function(source, args)
    if source ~= 0 or #args ~= 1 or not validNonce(args[1]) then return end
    acknowledge(args[1], 'status')
end, true)

RegisterCommand('zonely_announce', function(source, args)
    local nonce, encoded = args[1], args[2]
    if source ~= 0 or #args ~= 2 or not validNonce(nonce) or #encoded > 1600
        or #encoded % 2 ~= 0 or not encoded:match('^[0-9a-f]+$') then
        return
    end

    local message = encoded:gsub('..', function(pair)
        return string.char(tonumber(pair, 16))
    end)
    local length = utf8.len(message)
    if not length or length > 200 or message:find('%c') then return end

    TriggerClientEvent('zonely:announcement', -1, message)
    acknowledge(nonce, 'announce')
end, true)
