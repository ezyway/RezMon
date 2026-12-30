/*
 * Asynchronous calls on the system bus.
 *
 * The shell process must never block, so every call here uses the
 * asynchronous Gio.DBusConnection.call() and returns a promise. A call that
 * fails, because the service is not running or does not answer in time,
 * resolves to a failed result rather than throwing.
 */
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

/**
 * Call a method on the system bus and wait for the reply.
 *
 * @param {object} request - what to call
 * @param {string} request.busName - the bus name of the service
 * @param {string} request.objectPath - the object path of the object
 * @param {string} request.interfaceName - the interface of the method
 * @param {string} request.methodName - the method to call
 * @param {GLib.Variant|null} [request.parameters] - the arguments
 * @param {GLib.VariantType|null} [request.replyType] - the type of the reply
 * @param {number} [request.timeout] - how long to wait, in milliseconds
 * @param {Gio.Cancellable|null} [request.cancellable] - cancels the call
 * @returns {Promise<{ok: boolean, reply: GLib.Variant|null, error: string}>}
 */
export function callSystem({
    busName,
    objectPath,
    interfaceName,
    methodName,
    parameters = null,
    replyType = null,
    timeout = 2000,
    cancellable = null,
}) {
    return new Promise((resolve) => {
        const finish = (ok, reply, error) => resolve({ ok, reply, error });

        try {
            Gio.DBus.system.call(
                busName,
                objectPath,
                interfaceName,
                methodName,
                parameters,
                replyType,
                Gio.DBusCallFlags.NONE,
                timeout,
                cancellable,
                (connection, result) => {
                    try {
                        finish(true, connection.call_finish(result), '');
                    } catch (error) {
                        finish(false, null, error.message);
                    }
                });
        } catch (error) {
            finish(false, null, error.message);
        }
    });
}

/**
 * Read every property of an interface.
 *
 * @param {string} busName - the bus name of the service
 * @param {string} objectPath - the object path of the object
 * @param {string} interfaceName - the interface whose properties to read
 * @param {Gio.Cancellable|null} [cancellable] - cancels the call
 * @returns {Promise<object|null>} the properties, or null when unavailable
 */
export async function getAllProperties(busName, objectPath, interfaceName, cancellable = null) {
    const result = await callSystem({
        busName,
        objectPath,
        interfaceName: 'org.freedesktop.DBus.Properties',
        methodName: 'GetAll',
        parameters: new GLib.Variant('(s)', [interfaceName]),
        replyType: new GLib.VariantType('(a{sv})'),
        cancellable,
    });

    if (!result.ok)
        return null;

    return result.reply.recursiveUnpack()[0];
}

/**
 * Set a property on an interface.
 *
 * @param {string} busName - the bus name of the service
 * @param {string} objectPath - the object path of the object
 * @param {string} interfaceName - the interface that owns the property
 * @param {string} propertyName - the property to set
 * @param {GLib.Variant} value - the new value
 * @param {Gio.Cancellable|null} [cancellable] - cancels the call
 * @returns {Promise<{ok: boolean, error: string}>} the result of the write
 */
export async function setProperty(busName, objectPath, interfaceName, propertyName, value, cancellable = null) {
    const result = await callSystem({
        busName,
        objectPath,
        interfaceName: 'org.freedesktop.DBus.Properties',
        methodName: 'Set',
        parameters: new GLib.Variant('(ssv)', [interfaceName, propertyName, value]),
        replyType: null,
        cancellable,
    });

    return { ok: result.ok, error: result.error };
}
