RegisterNetEvent('zonely:announcement', function(message)
    if type(message) == 'string' then
        print('[Zonely] ' .. message)
    end
end)
